import { afterAll, beforeEach, describe, expect, spyOn, test } from "bun:test"
import type { AuthInfo } from "@modelcontextprotocol/server"
import * as accountData from "@/lib/services/account"
import { createConexoryMcpHandler, MCP_READ_SCOPE } from "@/lib/mcp/server"

type Summary = Awaited<ReturnType<typeof accountData.getAccountSummary>>
type Detail = Awaited<ReturnType<typeof accountData.getAccountProperty>>

const getAccountSummary = spyOn(accountData, "getAccountSummary").mockImplementation(() =>
  Promise.resolve({ plan: "free" } as Summary),
)
const listAccountProperties = spyOn(accountData, "listAccountProperties").mockImplementation(() => Promise.resolve([]))
const getAccountProperty = spyOn(accountData, "getAccountProperty").mockImplementation(() => Promise.resolve(null))

afterAll(() => {
  getAccountSummary.mockRestore()
  listAccountProperties.mockRestore()
  getAccountProperty.mockRestore()
})

const allowAll = async () => ({ allowed: true }) as const

const TOKENS: Record<string, string> = { "token-ana": "user-ana", "token-beto": "user-beto" }

const handler = createConexoryMcpHandler(async (_req, token): Promise<AuthInfo | undefined> => {
  const userId = token ? TOKENS[token] : undefined
  return userId ? { token: token!, clientId: "test-client", scopes: [MCP_READ_SCOPE], extra: { userId } } : undefined
}, allowAll)

async function rpc(method: string, params: Record<string, unknown>, token = "token-ana") {
  const res = await handler(
    new Request("http://localhost:3000/api/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
  )
  const text = await res.text()
  const data = text.split("\n").find((line) => line.startsWith("data: "))
  return JSON.parse(data ? data.slice(6) : text)
}

async function callTool(name: string, args: Record<string, unknown> = {}, token?: string) {
  const { result } = await rpc("tools/call", { name, arguments: args }, token)
  return result as { content: { type: string; text: string }[]; isError?: boolean }
}

beforeEach(() => {
  getAccountSummary.mockClear()
  listAccountProperties.mockClear()
  getAccountProperty.mockClear()
})

describe("MCP read tools", () => {
  test("lists the three tools as read-only with Spanish titles", async () => {
    const { result } = await rpc("tools/list", {})
    const readNames = ["get_account", "get_property", "list_properties"]
    const tools = (result.tools as { name: string; title: string; annotations: { readOnlyHint: boolean } }[]).filter(
      (t) => readNames.includes(t.name),
    )

    expect(tools.map((t) => t.name).sort()).toEqual(readNames)
    for (const tool of tools) {
      expect(tool.title).toBeTruthy()
      expect(tool.annotations.readOnlyHint).toBe(true)
    }
  })

  test("get_account reads the account of the token's user", async () => {
    const result = await callTool("get_account", {}, "token-beto")

    expect(getAccountSummary).toHaveBeenCalledWith("user-beto")
    expect(JSON.parse(result.content[0].text)).toEqual({ plan: "free" })
  })

  test("list_properties passes filters and the token's user", async () => {
    listAccountProperties.mockImplementationOnce(() =>
      Promise.resolve([{ id: "p1" }] as Awaited<ReturnType<typeof accountData.listAccountProperties>>),
    )

    const result = await callTool("list_properties", { published: true, sort: "visits" })

    expect(listAccountProperties).toHaveBeenCalledWith("user-ana", { published: true, sort: "visits" })
    expect(JSON.parse(result.content[0].text)).toEqual({ count: 1, properties: [{ id: "p1" }] })
  })

  test("list_properties rejects an unknown sort", async () => {
    const result = await callTool("list_properties", { sort: "price" })
    expect(result.isError).toBe(true)
    expect(listAccountProperties).not.toHaveBeenCalled()
  })

  test("get_property scopes the lookup to the token's user", async () => {
    getAccountProperty.mockImplementationOnce(() => Promise.resolve({ id: "p1" } as Detail))

    const result = await callTool("get_property", { propertyId: "p1" }, "token-beto")

    expect(getAccountProperty).toHaveBeenCalledWith("user-beto", "p1")
    expect(JSON.parse(result.content[0].text)).toEqual({ id: "p1" })
  })

  test("get_property reports another user's property as not found", async () => {
    const result = await callTool("get_property", { propertyId: "beto-property" })

    expect(getAccountProperty).toHaveBeenCalledWith("user-ana", "beto-property")
    expect(result.isError).toBe(true)
    expect(result.content[0].text).toBe("No encontramos esa propiedad en tu cuenta.")
  })

  test("get_account reports a missing account as an error", async () => {
    getAccountSummary.mockImplementationOnce(() => Promise.resolve(null))
    const result = await callTool("get_account")
    expect(result.isError).toBe(true)
  })

  test("rejects a token whose auth info carries no user", async () => {
    const noUser = createConexoryMcpHandler(async (_req, token) =>
      token ? { token, clientId: "test-client", scopes: [MCP_READ_SCOPE] } : undefined,
      allowAll,
    )
    const res = await noUser(
      new Request("http://localhost:3000/api/mcp", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: "Bearer x" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "get_account", arguments: {} } }),
      }),
    )
    const text = await res.text()
    expect(text).toContain("Solicitud sin usuario autenticado")
    expect(getAccountSummary).not.toHaveBeenCalled()
  })
})
