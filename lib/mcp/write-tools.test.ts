import { afterAll, beforeEach, describe, expect, spyOn, test } from "bun:test"
import type { AuthInfo } from "@modelcontextprotocol/server"
import { Prisma } from "@prisma/client"
import * as analytics from "@/lib/analytics"
import * as reporting from "@/lib/report-error"
import * as accountData from "@/lib/services/account"
import * as propertyService from "@/lib/services/properties"
import * as attachedImage from "@/lib/mcp/attached-image"
import { createConexoryMcpHandler, MCP_READ_SCOPE } from "@/lib/mcp/server"
import { MCP_WRITE_SCOPE } from "@/lib/oauth"

type Owned = propertyService.OwnedProperty

const ACTORS: Record<string, { id: string; isPremium: boolean; role: string }> = {
  "user-ana": { id: "user-ana", isPremium: false, role: "user" },
  "user-beto": { id: "user-beto", isPremium: true, role: "user" },
}

const ANA_PROPERTY: Owned = {
  id: "ana-1",
  slug: "abc1234",
  published: true,
  title: "Apartamento en Laureles",
  titleEn: null,
  type: "apartment",
  transactionType: "rent",
  price: new Prisma.Decimal(2500000),
  state: "Antioquia",
  city: "Medellín",
  neighborhood: "Laureles",
  area: 80,
  landArea: null,
  gatedCommunity: true,
  bedrooms: 3,
  bathrooms: 2,
  parking: 1,
  description: "Con balcón",
  descriptionEn: null,
  englishAvailable: false,
  images: ["https://blob/1.jpg"],
  videoUrl: null,
  latitude: 6.24,
  longitude: -75.59,
  showContact: true,
}

const getActor = spyOn(accountData, "getActor").mockImplementation((userId) =>
  Promise.resolve(ACTORS[userId] ?? null),
)
const findOwnedProperty = spyOn(propertyService, "findOwnedProperty").mockImplementation((userId, propertyId) =>
  Promise.resolve(userId === "user-ana" && propertyId === ANA_PROPERTY.id ? ANA_PROPERTY : null),
)
const createProperty = spyOn(propertyService, "createProperty").mockImplementation(() =>
  Promise.resolve({ success: true, id: "new-1", slug: "zzz9999" }),
)
const patchProperty = spyOn(propertyService, "patchProperty").mockImplementation(() =>
  Promise.resolve({ success: true }),
)
const setPublished = spyOn(propertyService, "setPublished").mockImplementation(() => Promise.resolve({ success: true }))
const deleteProperty = spyOn(propertyService, "deleteProperty").mockImplementation(() =>
  Promise.resolve({ success: true }),
)
const addPropertyPhoto = spyOn(propertyService, "addPropertyPhoto").mockImplementation(() =>
  Promise.resolve({ success: true, url: "https://blob/new.jpg", photos: 2, remaining: 8 }),
)
const downloadAttachedImage = spyOn(attachedImage, "downloadAttachedImage").mockImplementation(() =>
  Promise.resolve(Buffer.from("bytes")),
)
const reportError = spyOn(reporting, "reportError").mockImplementation(() => Promise.resolve())
const trackEvent = spyOn(analytics, "trackEvent").mockImplementation(() => Promise.resolve())

const spies = [trackEvent, getActor, findOwnedProperty, createProperty, patchProperty, setPublished, deleteProperty, addPropertyPhoto, downloadAttachedImage, reportError]

afterAll(() => {
  for (const spy of spies) spy.mockRestore()
})

beforeEach(() => {
  for (const spy of spies) spy.mockClear()
})

const TOKENS: Record<string, { userId: string; scopes: string[] }> = {
  "token-ana": { userId: "user-ana", scopes: [MCP_READ_SCOPE, MCP_WRITE_SCOPE] },
  "token-beto": { userId: "user-beto", scopes: [MCP_READ_SCOPE, MCP_WRITE_SCOPE] },
  "token-ana-readonly": { userId: "user-ana", scopes: [MCP_READ_SCOPE] },
}

const handler = createConexoryMcpHandler(async (_req, token): Promise<AuthInfo | undefined> => {
  const grant = token ? TOKENS[token] : undefined
  return grant ? { token: token!, clientId: "test-client", scopes: grant.scopes, extra: { userId: grant.userId } } : undefined
}, async () => ({ allowed: true }))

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
  return result as {
    content: { type: string; text: string }[]
    structuredContent?: Record<string, unknown>
    isError?: boolean
  }
}

const NEW_PROPERTY = {
  title: "Apartamento de 3 habitaciones en Laureles",
  type: "apartment",
  transactionType: "sale",
  priceCOP: 450_000_000,
  city: "Medellín",
  neighborhood: "Laureles",
  bedrooms: 3,
}

describe("MCP write tools", () => {
  test("annotates delete as destructive and the rest as non-destructive writes", async () => {
    const { result } = await rpc("tools/list", {})
    const tools = result.tools as { name: string; annotations: { readOnlyHint: boolean; destructiveHint: boolean } }[]
    const byName = Object.fromEntries(tools.map((t) => [t.name, t.annotations]))

    expect(byName.delete_property).toMatchObject({ readOnlyHint: false, destructiveHint: true })
    for (const name of ["create_property", "update_property", "set_published"]) {
      expect(byName[name]).toMatchObject({ readOnlyHint: false, destructiveHint: false })
    }
    expect(byName.get_share_link).toMatchObject({ readOnlyHint: true })
    expect(byName.generate_share_message).toBeUndefined()
  })

  test("write tools are tracked in PostHog like the read ones", async () => {
    await callTool("set_published", { propertyId: "ana-1", published: false })

    expect(trackEvent).toHaveBeenCalledWith("user-ana", "mcp_tool_called", {
      tool: "set_published",
      source: "mcp",
      success: true,
      client_id: "test-client",
    })
  })

  describe("create_property", () => {
    test("creates it for the token's user with the form's input shape and returns its public link", async () => {
      const result = await callTool("create_property", NEW_PROPERTY)

      expect(createProperty).toHaveBeenCalledTimes(1)
      const [actor, input] = createProperty.mock.calls[0]
      expect(actor).toEqual(ACTORS["user-ana"])
      expect(input).toMatchObject({
        title: NEW_PROPERTY.title,
        type: "apartment",
        transactionType: "sale",
        price: "450000000",
        city: "Medellín",
        neighborhood: "Laureles",
        bedrooms: "3",
        bathrooms: "",
        area: "",
        description: "",
        videoUrl: "",
        images: [],
        showContact: false,
        gatedCommunity: false,
      })
      expect(JSON.parse(result.content[0].text)).toEqual({
        id: "new-1",
        published: true,
        publicUrl: "http://localhost:3000/p/zzz9999",
        editUrl: "http://localhost:3000/dashboard/properties/new-1/edit",
        photos: 0,
      })
    })

    test("on the Free plan limit returns the service's message plus the upgrade link", async () => {
      createProperty.mockImplementationOnce(() =>
        Promise.resolve({ success: false, code: "plan_limit", error: "Has alcanzado el límite de 3 propiedades" }),
      )

      const result = await callTool("create_property", NEW_PROPERTY)

      expect(result.isError).toBe(true)
      expect(JSON.parse(result.content[0].text)).toEqual({
        error: "Has alcanzado el límite de 3 propiedades",
        upgradeUrl: "http://localhost:3000/dashboard/upgrade",
      })
    })

    test("on the Pro plan limit there's no upgrade link to offer", async () => {
      createProperty.mockImplementationOnce(() =>
        Promise.resolve({ success: false, code: "plan_limit", error: "Has alcanzado el máximo de 50" }),
      )

      const result = await callTool("create_property", NEW_PROPERTY, "token-beto")

      expect(result.isError).toBe(true)
      expect(result.content[0].text).toBe("Has alcanzado el máximo de 50")
    })

    test("rejects a transaction type outside the catalogue before reaching the service", async () => {
      const result = await callTool("create_property", { ...NEW_PROPERTY, transactionType: "venta" })
      expect(result.isError).toBe(true)
      expect(createProperty).not.toHaveBeenCalled()
    })

    test("a read-only token can't write and is told to reconnect", async () => {
      const result = await callTool("create_property", NEW_PROPERTY, "token-ana-readonly")

      expect(result.isError).toBe(true)
      expect(result.content[0].text).toContain("solo lectura")
      expect(result.content[0].text).toContain("agrégalo de nuevo")
      expect(createProperty).not.toHaveBeenCalled()
    })

    test("reports an unexpected failure and answers with a generic message", async () => {
      createProperty.mockImplementationOnce(() => Promise.reject(new Error("connection reset by db-host-123")))

      const result = await callTool("create_property", NEW_PROPERTY)

      expect(result.isError).toBe(true)
      expect(result.content[0].text).not.toContain("db-host-123")
      expect(reportError).toHaveBeenCalledTimes(1)
    })
  })

  describe("update_property", () => {
    test("sends only the changed fields, in the form's input shape", async () => {
      const result = await callTool("update_property", { propertyId: "ana-1", priceCOP: 2_300_000, neighborhood: null })

      expect(patchProperty).toHaveBeenCalledTimes(1)
      const [actor, propertyId, patch] = patchProperty.mock.calls[0]
      expect(actor.id).toBe("user-ana")
      expect(propertyId).toBe("ana-1")
      expect(patch).toEqual({ price: "2300000", neighborhood: "" })
      expect(JSON.parse(result.content[0].text)).toMatchObject({ id: "ana-1", updated: true })
    })

    test("a description edit carries nothing else, so photos and price stay untouched", async () => {
      await callTool("update_property", { propertyId: "ana-1", description: "Nueva descripción", gatedCommunity: false })
      expect(patchProperty.mock.calls[0][2]).toEqual({ description: "Nueva descripción", gatedCommunity: false })
    })

    test("on a property without operation asks for it instead of failing on an unrelated field", async () => {
      findOwnedProperty.mockImplementationOnce(() => Promise.resolve({ ...ANA_PROPERTY, transactionType: null }))

      const result = await callTool("update_property", { propertyId: "ana-1", description: "Nueva" })

      expect(result.isError).toBe(true)
      expect(result.content[0].text).toContain("transactionType")
      expect(patchProperty).not.toHaveBeenCalled()
    })

    test("on a property without operation accepts the change when it brings the operation", async () => {
      findOwnedProperty.mockImplementationOnce(() => Promise.resolve({ ...ANA_PROPERTY, transactionType: null }))

      await callTool("update_property", { propertyId: "ana-1", description: "Nueva", transactionType: "rent" })

      expect(patchProperty.mock.calls[0][2]).toEqual({ description: "Nueva", transactionType: "rent" })
    })

    test("surfaces the service's validation message", async () => {
      patchProperty.mockImplementationOnce(() => Promise.resolve({ success: false, error: "El título quedó muy largo" }))
      const result = await callTool("update_property", { propertyId: "ana-1", title: "x".repeat(100) })
      expect(result.isError).toBe(true)
      expect(result.content[0].text).toBe("El título quedó muy largo")
    })
  })

  describe("set_published", () => {
    test("hides a property and reports it has no public link", async () => {
      const result = await callTool("set_published", { propertyId: "ana-1", published: false })

      expect(setPublished).toHaveBeenCalledWith(ACTORS["user-ana"], "ana-1", false)
      expect(JSON.parse(result.content[0].text)).toEqual({ id: "ana-1", published: false, publicUrl: null })
    })

    test("on the Free plan limit offers the upgrade link", async () => {
      setPublished.mockImplementationOnce(() =>
        Promise.resolve({ success: false, code: "plan_limit", error: "Actualiza a Pro para activar más." }),
      )
      const result = await callTool("set_published", { propertyId: "ana-1", published: true })
      expect(JSON.parse(result.content[0].text)).toMatchObject({ upgradeUrl: "http://localhost:3000/dashboard/upgrade" })
    })
  })

  test("delete_property deletes the user's own property", async () => {
    const result = await callTool("delete_property", { propertyId: "ana-1" })

    expect(deleteProperty).toHaveBeenCalledWith(ACTORS["user-ana"], "ana-1")
    expect(JSON.parse(result.content[0].text)).toEqual({ id: "ana-1", deleted: true, title: ANA_PROPERTY.title })
  })

  describe("authorization: someone else's property", () => {
    const cases: [string, Record<string, unknown>][] = [
      ["update_property", { propertyId: "ana-1", priceCOP: 1 }],
      ["set_published", { propertyId: "ana-1", published: false }],
      ["delete_property", { propertyId: "ana-1" }],
      ["get_share_link", { propertyId: "ana-1" }],
    ]

    for (const [tool, args] of cases) {
      test(`${tool} answers not found and never touches it`, async () => {
        const result = await callTool(tool, args, "token-beto")

        expect(findOwnedProperty).toHaveBeenCalledWith("user-beto", "ana-1")
        expect(result.isError).toBe(true)
        expect(result.content[0].text).toContain("No encontramos esa propiedad")
        expect(patchProperty).not.toHaveBeenCalled()
        expect(setPublished).not.toHaveBeenCalled()
        expect(deleteProperty).not.toHaveBeenCalled()
      })
    }
  })

  describe("upload_property_image", () => {
    const image = {
      download_url: "https://files.oaiusercontent.com/file-abc",
      file_id: "file_abc",
      mime_type: "image/png",
      file_name: "sala.png",
    }

    test("declares its file input the way ChatGPT requires", async () => {
      const { result } = await rpc("tools/list", {})
      const tool = result.tools.find((t: { name: string }) => t.name === "upload_property_image")

      expect(tool._meta).toEqual({ "openai/fileParams": ["image"] })
      expect(tool.inputSchema.required).toEqual(["propertyId", "image"])
      const file = tool.inputSchema.properties.image
      expect(file.type).toBe("object")
      expect(Object.keys(file.properties).sort()).toEqual(["download_url", "file_id", "file_name", "mime_type"])
      expect(file.required.sort()).toEqual(["download_url", "file_id"])
      expect(tool.outputSchema.type).toBe("object")
    })

    test("adds the attached image and says how the gallery ended up", async () => {
      const result = await callTool("upload_property_image", { propertyId: "ana-1", image })

      const [actor, propertyId, loadPhoto, options] = addPropertyPhoto.mock.calls[0]
      expect(actor).toEqual(ACTORS["user-ana"])
      expect(propertyId).toBe("ana-1")
      expect(options).toEqual({ setAsCover: false })
      await loadPhoto()
      expect(downloadAttachedImage).toHaveBeenCalledWith(image)

      const expected = {
        uploaded: true,
        propertyId: "ana-1",
        imageUrl: "https://blob/new.jpg",
        isCover: false,
        photos: 2,
        remainingPhotos: 8,
        publicUrl: "http://localhost:3000/p/abc1234",
        editUrl: "http://localhost:3000/dashboard/properties/ana-1/edit",
      }
      expect(result.structuredContent).toEqual(expected)
      expect(JSON.parse(result.content[0].text)).toEqual(expected)
    })

    test("works on a hidden property without publishing it", async () => {
      findOwnedProperty.mockImplementationOnce(() => Promise.resolve({ ...ANA_PROPERTY, published: false }))
      const result = await callTool("upload_property_image", { propertyId: "ana-1", image, setAsCover: true })

      expect(result.structuredContent).toMatchObject({ uploaded: true, isCover: true, publicUrl: null })
      expect(setPublished).not.toHaveBeenCalled()
    })

    test("needs the write scope and a property of the agent", async () => {
      expect((await callTool("upload_property_image", { propertyId: "ana-1", image }, "token-ana-readonly")).isError).toBe(true)
      expect((await callTool("upload_property_image", { propertyId: "ana-1", image }, "token-beto")).isError).toBe(true)
      expect(addPropertyPhoto).not.toHaveBeenCalled()
    })

    test("at the Free photo limit returns the edit and upgrade links", async () => {
      addPropertyPhoto.mockImplementationOnce(() =>
        Promise.resolve({ success: false, code: "plan_limit", error: "Tu plan permite máximo 10 fotos" }),
      )
      const result = await callTool("upload_property_image", { propertyId: "ana-1", image })

      expect(result.isError).toBe(true)
      expect(JSON.parse(result.content[0].text)).toEqual({
        error: "Tu plan permite máximo 10 fotos",
        editUrl: "http://localhost:3000/dashboard/properties/ana-1/edit",
        upgradeUrl: "http://localhost:3000/dashboard/upgrade",
      })
    })

    test("a storage failure is reported and answered with a generic message", async () => {
      addPropertyPhoto.mockImplementationOnce(() => Promise.reject(new Error("blob token xyz")))
      const result = await callTool("upload_property_image", { propertyId: "ana-1", image })

      expect(result.isError).toBe(true)
      expect(result.content[0].text).not.toContain("xyz")
      expect(reportError).toHaveBeenCalledTimes(1)
    })
  })

  describe("get_share_link", () => {
    test("returns the public link and the operation as stored, not a hardcoded sale", async () => {
      const result = await callTool("get_share_link", { propertyId: "ana-1" })

      expect(JSON.parse(result.content[0].text)).toMatchObject({
        publicUrl: "http://localhost:3000/p/abc1234",
        type: "Apartamento",
        transaction: "Arriendo",
        priceCOP: 2_500_000,
        location: "Laureles, Medellín",
      })
    })

    test("works with a read-only token", async () => {
      const result = await callTool("get_share_link", { propertyId: "ana-1" }, "token-ana-readonly")
      expect(result.isError).toBeUndefined()
    })

    test("a hidden property has no link to share", async () => {
      findOwnedProperty.mockImplementationOnce(() => Promise.resolve({ ...ANA_PROPERTY, published: false }))
      const result = await callTool("get_share_link", { propertyId: "ana-1" })
      expect(result.isError).toBe(true)
      expect(result.content[0].text).toContain("set_published")
    })
  })
})
