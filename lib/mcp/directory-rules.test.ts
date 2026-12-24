import { expect, test } from "bun:test"
import type { AuthInfo } from "@modelcontextprotocol/server"
import { createConexoryMcpHandler, MCP_READ_SCOPE } from "@/lib/mcp/server"

type Tool = { name: string; title?: string; description?: string; annotations?: Record<string, boolean> }

const handler = createConexoryMcpHandler(
  async (): Promise<AuthInfo> => ({ token: "t", clientId: "c", scopes: [MCP_READ_SCOPE], extra: { userId: "u1" } }),
  async () => ({ allowed: true }),
)

async function listTools(): Promise<Tool[]> {
  const res = await handler(
    new Request("http://localhost:3000/api/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        authorization: "Bearer t",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
    }),
  )
  const text = await res.text()
  const data = text.split("\n").find((line) => line.startsWith("data: "))
  return JSON.parse(data ? data.slice(6) : text).result.tools
}

const READ = { readOnlyHint: true, destructiveHint: false, openWorldHint: false }

// The whole list, so a new tool can't be added without deciding its annotations.
const EXPECTED: Record<string, Record<string, boolean>> = {
  get_account: READ,
  list_properties: READ,
  get_property: READ,
  get_share_link: READ,
  show_properties: READ,
  create_property: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
  upload_property_image: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
  update_property: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
  set_published: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
  delete_property: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
}

test("every tool has a title, a description and the right annotations", async () => {
  const tools = await listTools()

  expect(tools.map((t) => t.name).sort()).toEqual(Object.keys(EXPECTED).sort())
  for (const tool of tools) {
    expect(tool.title).toBeTruthy()
    expect(tool.description).toBeTruthy()
    expect(tool.annotations).toMatchObject(EXPECTED[tool.name])
  }
})

test("no tool definition links to or promotes a plan change", async () => {
  expect(JSON.stringify(await listTools())).not.toMatch(/upgrade|pasar a Pro|Actualiza a Pro/i)
})
