import type { AuthInfo, CallToolResult, McpServer, ServerContext } from "@modelcontextprotocol/server"
import { createMcpHandler, withMcpAuth } from "mcp-handler"
import { trackEvent } from "@/lib/analytics"
import { rateLimitedResponse, type RateLimitDecision } from "@/lib/mcp/rate-limit"
import { registerPropertyCards } from "@/lib/mcp/property-cards"
import { registerReadTools } from "@/lib/mcp/tools"
import { registerWriteTools } from "@/lib/mcp/write-tools"
import { MCP_SCOPES } from "@/lib/oauth"
import { reportError } from "@/lib/report-error"

type VerifyToken = (req: Request, bearerToken?: string) => Promise<AuthInfo | undefined>
type RateLimit = (userId: string, clientId: string) => Promise<RateLimitDecision>

export const PROTECTED_RESOURCE_METADATA_PATH = "/.well-known/oauth-protected-resource"
export const MCP_READ_SCOPE: (typeof MCP_SCOPES)[number] = "account:read"

type ToolCallback = (...args: unknown[]) => CallToolResult | Promise<CallToolResult>

// Every tool registered on this server reports its call to PostHog, so a new
// tool is tracked without having to remember it.
export function trackToolCalls(server: McpServer) {
  const register = server.registerTool.bind(server) as (name: string, config: unknown, cb: ToolCallback) => unknown
  server.registerTool = ((name: string, config: unknown, callback: ToolCallback) =>
    register(name, config, async (...args: unknown[]) => {
      const authInfo = (args.at(-1) as ServerContext | undefined)?.http?.authInfo
      let success = false
      try {
        const result = await callback(...args)
        success = !result.isError
        return result
      } finally {
        const userId = authInfo?.extra?.userId
        if (typeof userId === "string") {
          await trackEvent(userId, "mcp_tool_called", { tool: name, source: "mcp", success, client_id: authInfo!.clientId })
        }
      }
    })) as typeof server.registerTool
}

function registerTools(server: McpServer) {
  trackToolCalls(server)
  registerReadTools(server)
  registerWriteTools(server)
  registerPropertyCards(server)
}

// Counted after authentication, per connected app. If the counter itself fails
// the request goes through: an outage of the limiter must not take the connector down.
function withRateLimit(handler: (req: Request) => Promise<Response>, rateLimit: RateLimit) {
  return async (req: Request): Promise<Response> => {
    const authInfo = (req as Request & { auth?: AuthInfo }).auth
    const userId = authInfo?.extra?.userId
    if (authInfo && typeof userId === "string") {
      try {
        const decision = await rateLimit(userId, authInfo.clientId)
        if (!decision.allowed) return rateLimitedResponse(decision.retryAfterSeconds)
      } catch (error) {
        await reportError("MCP rate limit check failed", error)
      }
    }
    return handler(req)
  }
}

// Claude and ChatGPT ask for exactly the scopes named in the 401 challenge, and
// mcp-handler only names the required ones: without this they'd connect read-only
// and never reach the write tools. Read access stays the minimum to use the server.
function withFullScopeChallenge(handler: (req: Request) => Promise<Response>) {
  return async (req: Request): Promise<Response> => {
    const res = await handler(req)
    const challenge = res.headers.get("www-authenticate")
    if (res.status !== 401 || !challenge) return res
    const headers = new Headers(res.headers)
    headers.set("www-authenticate", challenge.replace(/\bscope="[^"]*"/, `scope="${MCP_SCOPES.join(" ")}"`))
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers })
  }
}

export function createConexoryMcpHandler(verifyToken: VerifyToken, rateLimit: RateLimit) {
  const handler = createMcpHandler(registerTools, {
    serverInfo: { name: "conexory", version: "1.0.0" },
    // Tools and resources only change with a deploy. Announcing change notifications makes
    // clients hold a stream open waiting for them, until Vercel kills it at 300 seconds.
    capabilities: { tools: { listChanged: false }, resources: { listChanged: false } },
    instructions:
      "Conexory es la herramienta con la que un agente inmobiliario en Colombia publica sus propiedades y las " +
      "comparte por WhatsApp. Responde siempre en español y con los precios en pesos colombianos. " +
      "Cuando el agente quiera ver propiedades, muéstralas con show_properties en vez de escribir una lista. " +
      "Si el agente adjunta fotos para una propiedad, agrégalas con upload_property_image; si tu app no envía " +
      "archivos adjuntos, comparte el link de edición para que las suba en Conexory.",
  })
  return withFullScopeChallenge(
    withMcpAuth(withRateLimit(handler, rateLimit), verifyToken, {
      required: true,
      requiredScopes: [MCP_READ_SCOPE],
      resourceMetadataPath: PROTECTED_RESOURCE_METADATA_PATH,
    }),
  )
}
