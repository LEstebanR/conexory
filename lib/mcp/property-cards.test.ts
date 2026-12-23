import { afterAll, beforeEach, describe, expect, spyOn, test } from "bun:test"
import type { AuthInfo } from "@modelcontextprotocol/server"
import * as analytics from "@/lib/analytics"
import { MAX_PROPERTY_CARDS, PROPERTY_CARDS_URI } from "@/lib/mcp/property-cards"
import { createConexoryMcpHandler, MCP_READ_SCOPE } from "@/lib/mcp/server"
import * as accountData from "@/lib/services/account"

const CARD = {
  id: "p1",
  title: "Apartamento en Laureles",
  price: "$ 2.500.000",
  details: "Apartamento en arriendo · Laureles, Medellín",
  published: true,
  photoUrl: "http://localhost:3000/_next/image?url=x&w=640&q=75",
  publicUrl: "http://localhost:3000/p/abc1234",
  editUrl: "http://localhost:3000/dashboard/properties/p1/edit",
}

const getPropertyCards = spyOn(accountData, "getPropertyCards")
const trackEvent = spyOn(analytics, "trackEvent").mockImplementation(() => Promise.resolve())

beforeEach(() => {
  getPropertyCards.mockReset().mockResolvedValue([CARD])
})

afterAll(() => {
  getPropertyCards.mockRestore()
  trackEvent.mockRestore()
})

const handler = createConexoryMcpHandler(
  async (): Promise<AuthInfo> => ({
    token: "t",
    clientId: "test-client",
    scopes: [MCP_READ_SCOPE],
    extra: { userId: "user-ana" },
  }),
  async () => ({ allowed: true }),
)

async function rpc(method: string, params: Record<string, unknown>) {
  const res = await handler(
    new Request("http://localhost:3000/api/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        authorization: "Bearer t",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
  )
  const text = await res.text()
  const data = text.split("\n").find((line) => line.startsWith("data: "))
  return JSON.parse(data ? data.slice(6) : text).result
}

const show = (propertyIds: string[]) => rpc("tools/call", { name: "show_properties", arguments: { propertyIds } })

describe("show_properties", () => {
  test("points to the page that draws the cards", async () => {
    const { tools } = await rpc("tools/list", {})
    const tool = tools.find((t: { name: string }) => t.name === "show_properties")
    expect(tool._meta.ui).toEqual({ resourceUri: PROPERTY_CARDS_URI })
    expect(tool.annotations.readOnlyHint).toBe(true)

    const { resources } = await rpc("resources/list", {})
    expect(resources).toMatchObject([{ uri: PROPERTY_CARDS_URI, mimeType: "text/html;profile=mcp-app" }])
  })

  test("sends the cards of the token's user, also as text for apps that can't draw them", async () => {
    const result = await show(["p1"])
    expect(getPropertyCards).toHaveBeenCalledWith("user-ana", ["p1"])
    expect(result.structuredContent).toEqual({ properties: [CARD] })
    expect(JSON.parse(result.content[0].text)).toEqual({ properties: [CARD] })
  })

  test("reports when none of them is in the account", async () => {
    getPropertyCards.mockResolvedValue([])
    const result = await show(["someone-elses"])
    expect(result.isError).toBe(true)
    expect(result.content[0].text).toBe("No encontramos esas propiedades en tu cuenta.")
  })

  test("limits how many are shown at once", async () => {
    expect((await show([])).isError).toBe(true)
    expect((await show(Array.from({ length: MAX_PROPERTY_CARDS + 1 }, (_, i) => `p${i}`))).isError).toBe(true)
    expect(getPropertyCards).not.toHaveBeenCalled()
  })
})

describe("the cards page", () => {
  test("only allows images from Conexory and no connections", async () => {
    const { contents } = await rpc("resources/read", { uri: PROPERTY_CARDS_URI })
    expect(contents[0]).toMatchObject({ uri: PROPERTY_CARDS_URI, mimeType: "text/html;profile=mcp-app" })
    expect(contents[0]._meta.ui.csp).toEqual({ resourceDomains: ["http://localhost:3000"], connectDomains: [] })
  })

  test("gives ChatGPT its domain without the standard key, which Claude would reject", async () => {
    const { contents } = await rpc("resources/read", { uri: PROPERTY_CARDS_URI })
    expect(contents[0]._meta["openai/widgetDomain"]).toBe("http://localhost:3000")
    expect(contents[0]._meta.ui.domain).toBeUndefined()
  })

  test("still answers a chat app that remembers the URI of an earlier deploy", async () => {
    const uri = "ui://conexory/property-cards/older"
    const { contents } = await rpc("resources/read", { uri })
    expect(contents[0].uri).toBe(uri)
    expect(contents[0].text).toStartWith("<!DOCTYPE html>")
  })
})
