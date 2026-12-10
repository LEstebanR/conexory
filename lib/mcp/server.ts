import type { AuthInfo, McpServer } from "@modelcontextprotocol/server"
import { createMcpHandler, withMcpAuth } from "mcp-handler"
import { registerReadTools } from "@/lib/mcp/tools"
import { registerWriteTools } from "@/lib/mcp/write-tools"
import type { MCP_SCOPES } from "@/lib/oauth"

type VerifyToken = (req: Request, bearerToken?: string) => Promise<AuthInfo | undefined>

export const PROTECTED_RESOURCE_METADATA_PATH = "/.well-known/oauth-protected-resource"
export const MCP_READ_SCOPE: (typeof MCP_SCOPES)[number] = "account:read"

function registerTools(server: McpServer) {
  registerReadTools(server)
  registerWriteTools(server)
}

export function createConexoryMcpHandler(verifyToken: VerifyToken) {
  const handler = createMcpHandler(registerTools, {
    serverInfo: { name: "conexory", version: "1.0.0" },
    instructions:
      "Conexory es la herramienta con la que un agente inmobiliario en Colombia publica sus propiedades y las " +
      "comparte por WhatsApp. Responde siempre en español y con los precios en pesos colombianos.",
  })
  return withMcpAuth(handler, verifyToken, {
    required: true,
    requiredScopes: [MCP_READ_SCOPE],
    resourceMetadataPath: PROTECTED_RESOURCE_METADATA_PATH,
  })
}
