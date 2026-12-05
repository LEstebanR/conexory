import { describe, expect, test } from "bun:test"
import { POST } from "./route"

function mcpRequest(headers: Record<string, string> = {}) {
  return new Request("https://conexory.com/api/mcp", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
  })
}

describe("/api/mcp", () => {
  test("answers 401 with a challenge pointing at the protected resource metadata", async () => {
    const res = await POST(mcpRequest())

    expect(res.status).toBe(401)
    const challenge = res.headers.get("www-authenticate") ?? ""
    expect(challenge).toStartWith("Bearer ")
    expect(challenge).toContain('resource_metadata="https://conexory.com/.well-known/oauth-protected-resource"')
  })

  test("rejects a bearer token it cannot verify", async () => {
    const res = await POST(mcpRequest({ authorization: "Bearer not-a-real-token" }))
    expect(res.status).toBe(401)
  })
})
