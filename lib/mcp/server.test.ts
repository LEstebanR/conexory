import { expect, test } from "bun:test"
import { createConexoryMcpHandler, MCP_READ_SCOPE } from "./server"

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
  const handler = createConexoryMcpHandler(async () => undefined)

  const res = await handler(listTools())

  expect(res.status).toBe(401)
  expect(res.headers.get("www-authenticate")).toContain(
    'resource_metadata="http://localhost:3000/.well-known/oauth-protected-resource"',
  )
})

test("answers 403 asking for the read scope when the token lacks it", async () => {
  const handler = createConexoryMcpHandler(async (_req, token) =>
    token ? { token, clientId: "c", scopes: ["offline_access"], extra: { userId: "u1" } } : undefined,
  )

  const res = await handler(listTools("Bearer abc"))

  expect(res.status).toBe(403)
  expect(res.headers.get("www-authenticate")).toContain(`scope="${MCP_READ_SCOPE}"`)
})

test("rejects an expired token", async () => {
  const handler = createConexoryMcpHandler(async (_req, token) =>
    token ? { token, clientId: "c", scopes: [MCP_READ_SCOPE], expiresAt: 1, extra: { userId: "u1" } } : undefined,
  )

  expect((await handler(listTools("Bearer abc"))).status).toBe(401)
})
