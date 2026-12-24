import { afterAll, describe, expect, spyOn, test } from "bun:test"
import * as analytics from "@/lib/analytics"
import * as reporting from "@/lib/report-error"
import * as accountData from "@/lib/services/account"
import { MCP_SCOPES } from "@/lib/oauth"
import { createMcpTokenVerifier } from "./auth"
import { createConexoryMcpHandler, MCP_READ_SCOPE } from "./server"

const mockReportError = spyOn(reporting, "reportError").mockImplementation(() => Promise.resolve())
const mockTrackEvent = spyOn(analytics, "trackEvent").mockImplementation(() => Promise.resolve())
const mockGetProperty = spyOn(accountData, "getAccountProperty").mockImplementation(() => Promise.resolve(null))

afterAll(() => {
  mockReportError.mockRestore()
  mockTrackEvent.mockRestore()
  mockGetProperty.mockRestore()
})

const allowAll = async () => ({ allowed: true }) as const

function listTools(authorization?: string) {
  return new Request("http://localhost:3000/api/mcp", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...(authorization ? { authorization } : {}),
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
  })
}

test("requires a bearer token before reaching the MCP server", async () => {
  const handler = createConexoryMcpHandler(async () => undefined, allowAll)

  const res = await handler(listTools())

  expect(res.status).toBe(401)
  expect(res.headers.get("www-authenticate")).toContain(
    'resource_metadata="http://localhost:3000/.well-known/oauth-protected-resource"',
  )
})

test("the 401 challenge names every scope, so assistants ask for write access when connecting", async () => {
  const handler = createConexoryMcpHandler(async () => undefined, allowAll)

  const res = await handler(listTools())

  expect(res.headers.get("www-authenticate")).toContain(`scope="${MCP_SCOPES.join(" ")}"`)
  expect(await res.json()).toMatchObject({ error: "invalid_token" })
})

test("a read-only token still gets in", async () => {
  const handler = createConexoryMcpHandler(async (_req, token) =>
    token ? { token, clientId: "c", scopes: [MCP_READ_SCOPE], extra: { userId: "u1" } } : undefined,
    allowAll,
  )

  expect((await handler(listTools("Bearer abc"))).status).toBe(200)
})

test("answers 403 asking for the read scope when the token lacks it", async () => {
  const handler = createConexoryMcpHandler(async (_req, token) =>
    token ? { token, clientId: "c", scopes: ["offline_access"], extra: { userId: "u1" } } : undefined,
    allowAll,
  )

  const res = await handler(listTools("Bearer abc"))

  expect(res.status).toBe(403)
  expect(res.headers.get("www-authenticate")).toContain(`scope="${MCP_READ_SCOPE}"`)
})

test("rejects an expired token", async () => {
  const handler = createConexoryMcpHandler(async (_req, token) =>
    token ? { token, clientId: "c", scopes: [MCP_READ_SCOPE], expiresAt: 1, extra: { userId: "u1" } } : undefined,
    allowAll,
  )

  expect((await handler(listTools("Bearer abc"))).status).toBe(401)
})

describe("rate limiting", () => {
  const authed = async (_req: Request, token?: string) =>
    token ? { token, clientId: "claude", scopes: [MCP_READ_SCOPE], extra: { userId: "u1" } } : undefined

  test("counts the call against the token's user and app", async () => {
    const calls: [string, string][] = []
    const handler = createConexoryMcpHandler(authed, async (userId, clientId) => {
      calls.push([userId, clientId])
      return { allowed: true }
    })

    expect((await handler(listTools("Bearer abc"))).status).toBe(200)
    expect(calls).toEqual([["u1", "claude"]])
  })

  test("past the limit answers 429 with a clear JSON-RPC error and Retry-After, not a 500", async () => {
    const handler = createConexoryMcpHandler(authed, async () => ({ allowed: false, retryAfterSeconds: 42 }))

    const res = await handler(listTools("Bearer abc"))

    expect(res.status).toBe(429)
    expect(res.headers.get("retry-after")).toBe("42")
    const body = await res.json()
    expect(body.jsonrpc).toBe("2.0")
    expect(body.error.message).toContain("Espera 42 segundos")
  })

  test("doesn't count unauthenticated requests", async () => {
    let calls = 0
    const handler = createConexoryMcpHandler(async () => undefined, async () => {
      calls++
      return { allowed: true }
    })

    expect((await handler(listTools())).status).toBe(401)
    expect(calls).toBe(0)
  })

  test("lets the call through and reports it when the limiter fails", async () => {
    mockReportError.mockClear()
    const failure = new Error("db down")
    const handler = createConexoryMcpHandler(authed, async () => {
      throw failure
    })

    expect((await handler(listTools("Bearer abc"))).status).toBe(200)
    expect(mockReportError).toHaveBeenCalledWith("MCP rate limit check failed", failure)
  })
})

describe("revocation", () => {
  test("after revoking the app, the next call with the same token answers 401", async () => {
    let revoked = false
    const verify = createMcpTokenVerifier(
      async () => ({ sub: "u1", azp: "claude", scope: MCP_READ_SCOPE, iat: 1700000000 }),
      async () => !revoked,
    )
    const handler = createConexoryMcpHandler(verify, allowAll)

    expect((await handler(listTools("Bearer abc"))).status).toBe(200)
    revoked = true
    expect((await handler(listTools("Bearer abc"))).status).toBe(401)
  })
})

describe("analytics", () => {
  test("tracks every tool call in PostHog with source mcp", async () => {
    mockTrackEvent.mockClear()
    const handler = createConexoryMcpHandler(
      async (_req, token) =>
        token ? { token, clientId: "claude", scopes: [MCP_READ_SCOPE], extra: { userId: "u1" } } : undefined,
      allowAll,
    )
    const req = new Request("http://localhost:3000/api/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        authorization: "Bearer abc",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "get_property", arguments: { propertyId: "missing" } },
      }),
    })

    await (await handler(req)).text()

    expect(mockTrackEvent).toHaveBeenCalledWith("u1", "mcp_tool_called", {
      tool: "get_property",
      source: "mcp",
      success: false,
      client_id: "claude",
    })
  })
})

test("doesn't hold a stream open for change notifications it never sends", async () => {
  const handler = createConexoryMcpHandler(
    async () => ({ token: "t", clientId: "c", scopes: [MCP_READ_SCOPE], extra: { userId: "u1" } }),
    allowAll,
  )
  const res = await handler(
    new Request("http://localhost:3000/api/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        authorization: "Bearer t",
        "mcp-protocol-version": "2026-07-28",
        "mcp-method": "subscriptions/listen",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "subscriptions/listen",
        params: {
          notifications: { toolsListChanged: true, resourcesListChanged: true },
          _meta: {
            "io.modelcontextprotocol/protocolVersion": "2026-07-28",
            "io.modelcontextprotocol/clientInfo": { name: "test", version: "1" },
            "io.modelcontextprotocol/clientCapabilities": {},
          },
        },
      }),
    }),
  )

  expect(res.status).toBe(200)
  expect(await res.text()).toContain('"resultType":"complete"')
})
