import { afterAll, beforeAll, beforeEach, describe, expect, spyOn, test } from "bun:test"
import type { AuthInfo } from "@modelcontextprotocol/server"
import * as blob from "@vercel/blob"
import sharp from "sharp"
import { PUT } from "@/app/api/mcp/uploads/[token]/route"
import * as analytics from "@/lib/analytics"
import { MAX_UPLOAD_BYTES } from "@/lib/mcp/photo-upload"
import { createConexoryMcpHandler, MCP_READ_SCOPE } from "@/lib/mcp/server"
import { MCP_WRITE_SCOPE } from "@/lib/oauth"
import { FREE_PHOTO_LIMIT } from "@/lib/plans"
import * as reporting from "@/lib/report-error"
import * as accountData from "@/lib/services/account"
import * as propertyService from "@/lib/services/properties"

const FILES = "io.modelcontextprotocol/files"
const TOOL = "attach_property_photo"
const ENV_KEYS = ["BETTER_AUTH_SECRET", "MCP_FILE_UPLOAD_TEST_USERS"] as const
const realEnv = ENV_KEYS.map((key) => [key, process.env[key]] as const)

const stored = new Map<string, Buffer>()
let images: string[] = []
let received: Buffer[] = []
let photo: Buffer

const put = spyOn(blob, "put")
const get = spyOn(blob, "get")
const del = spyOn(blob, "del")
const getActor = spyOn(accountData, "getActor")
const findOwnedProperty = spyOn(propertyService, "findOwnedProperty")
const addPropertyPhoto = spyOn(propertyService, "addPropertyPhoto")
const reportError = spyOn(reporting, "reportError")
const trackEvent = spyOn(analytics, "trackEvent")
const spies = [put, get, del, getActor, findOwnedProperty, addPropertyPhoto, reportError, trackEvent]

beforeAll(async () => {
  photo = await sharp({ create: { width: 40, height: 30, channels: 3, background: "#888" } }).png().toBuffer()
})

beforeEach(() => {
  process.env.BETTER_AUTH_SECRET = "test-secret"
  process.env.MCP_FILE_UPLOAD_TEST_USERS = "ana, beto"
  stored.clear()
  images = ["https://blob/1.jpg"]
  received = []
  for (const spy of spies) spy.mockReset()
  put.mockImplementation((async (path: string, bytes: Buffer) => {
    stored.set(path, bytes)
    return { url: `https://blob/${path}` }
  }) as unknown as typeof blob.put)
  get.mockImplementation((async (path: string) => {
    const bytes = stored.get(path)
    if (!bytes) return null
    return { statusCode: 200, stream: new Response(new Uint8Array(bytes)).body, blob: { size: bytes.length } }
  }) as unknown as typeof blob.get)
  del.mockImplementation((async (path: string) => void stored.delete(path)) as unknown as typeof blob.del)
  getActor.mockImplementation(async (id) => ({ id, isPremium: false, role: "user" }))
  findOwnedProperty.mockImplementation((async (userId: string, id: string) =>
    userId === "ana" && id.startsWith("ana-")
      ? { id, slug: "abc", published: true, images }
      : null) as unknown as typeof propertyService.findOwnedProperty)
  addPropertyPhoto.mockImplementation(async (_actor, _id, load) => {
    try {
      received.push(Buffer.from(await load()))
    } catch (error) {
      return { success: false, error: (error as Error).message }
    }
    return { success: true, url: "https://blob/new.jpg", photos: 2, remaining: 8 }
  })
  reportError.mockResolvedValue(undefined)
  trackEvent.mockResolvedValue(undefined)
})

afterAll(() => {
  for (const spy of spies) spy.mockRestore()
  for (const [key, value] of realEnv) {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
})

const handler = createConexoryMcpHandler(
  async (_req, token): Promise<AuthInfo | undefined> =>
    token
      ? { token, clientId: "claude", scopes: [MCP_READ_SCOPE, MCP_WRITE_SCOPE], extra: { userId: token } }
      : undefined,
  async () => ({ allowed: true }),
)

type Options = { user?: string; modern?: boolean; uploads?: boolean }

async function rpc(
  method: string,
  params: Record<string, unknown> = {},
  { user = "ana", modern = true, uploads = true }: Options = {},
) {
  const _meta = {
    "io.modelcontextprotocol/protocolVersion": "2026-07-28",
    "io.modelcontextprotocol/clientInfo": { name: "claude", version: "1" },
    "io.modelcontextprotocol/clientCapabilities": uploads ? { extensions: { [FILES]: { upload: {} } } } : {},
  }
  const res = await handler(
    new Request("http://localhost:3000/api/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        authorization: `Bearer ${user}`,
        ...(modern ? { "mcp-protocol-version": "2026-07-28", "mcp-method": method } : {}),
        ...(modern && typeof params.name === "string" ? { "mcp-name": params.name } : {}),
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: modern ? { ...params, _meta } : params }),
    }),
  )
  const text = await res.text()
  const data = text.split("\n").find((line) => line.startsWith("data: "))
  return { status: res.status, ...JSON.parse(data ? data.slice(6) : text) }
}

const args = (over: Record<string, unknown> = {}, file: Record<string, unknown> = {}) => ({
  propertyId: "ana-1",
  file: { id: "file-1", name: "sala.png", mimeType: "image/png", size: photo.length, ...file },
  ...over,
})

const attach = (toolArgs = args(), requestState?: string, options?: Options) =>
  rpc("tools/call", { name: TOOL, arguments: toolArgs, ...(requestState ? { requestState } : {}) }, options)

async function send(result: { _meta: Record<string, { uploads: { url: string }[] }> }, bytes = photo) {
  const { url } = result._meta[FILES].uploads[0]
  const request = new Request(url, { method: "PUT", body: new Uint8Array(bytes) })
  return PUT(request, { params: Promise.resolve({ token: url.split("/").at(-1)! }) })
}

const toolNames = async (options?: Options) =>
  (await rpc("tools/list", {}, options)).result.tools.map((tool: { name: string }) => tool.name)

describe("who sees the tool", () => {
  test("a test account gets the tool, with its file input, and the extension", async () => {
    const { result } = await rpc("tools/list")
    const tool = result.tools.find((t: { name: string }) => t.name === TOOL)
    expect(tool.inputSchema.properties.file["x-mcp-file"]).toMatchObject({ maxSize: MAX_UPLOAD_BYTES })
    expect(tool.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: false, openWorldHint: true })

    const discovered = (await rpc("server/discover")).result.capabilities
    expect(discovered.extensions).toEqual({ [FILES]: { upload: {} } })
  })

  test("nobody else does, and they can't call it either", async () => {
    expect(await toolNames({ user: "carla" })).not.toContain(TOOL)
    expect((await rpc("server/discover", {}, { user: "carla" })).result.capabilities.extensions).toBeUndefined()
    expect((await attach(args(), undefined, { user: "carla" })).error).toBeDefined()

    process.env.MCP_FILE_UPLOAD_TEST_USERS = ""
    expect(await toolNames()).not.toContain(TOOL)
  })

  test("clients on earlier revisions keep today's tools", async () => {
    const names = await toolNames({ modern: false })
    expect(names).toContain("upload_property_image")
    expect(names).not.toContain(TOOL)
  })
})

describe("attaching a photo", () => {
  test("asks for the file, receives it and adds it to the right property", async () => {
    const first = (await attach(args({ setAsCover: true }))).result
    expect(first.resultType).toBe("input_required")
    expect(first._meta[FILES].uploads[0]).toMatchObject({ fileId: "file-1", credentials: "omit" })
    expect(addPropertyPhoto).not.toHaveBeenCalled()
    expect(trackEvent).not.toHaveBeenCalled()

    expect((await send(first)).status).toBe(204)
    const { result } = await attach(args({ setAsCover: true }), first.requestState)

    expect(result.structuredContent).toMatchObject({ uploaded: true, propertyId: "ana-1", isCover: true, photos: 2 })
    expect(addPropertyPhoto.mock.calls[0][1]).toBe("ana-1")
    expect(Buffer.compare(received[0], photo)).toBe(0)
    expect(stored.size).toBe(0)
    expect(trackEvent).toHaveBeenCalledTimes(1)
  })

  test("repeating the last call doesn't add the photo twice", async () => {
    const first = (await attach()).result
    await send(first)
    await attach(args(), first.requestState)

    const { result } = await attach(args(), first.requestState)
    expect(result.isError).toBe(true)
    expect(result.content[0].text).toContain("ya se había agregado")
    expect(received).toHaveLength(1)
  })

  test("fails when the file never arrived", async () => {
    const first = (await attach()).result
    const { result } = await attach(args(), first.requestState)
    expect(result.isError).toBe(true)
    expect(received).toHaveLength(0)
  })

  test("still adds the photo when the temporary copy can't be deleted", async () => {
    const first = (await attach()).result
    await send(first)
    del.mockRejectedValue(new Error("blob down"))
    expect((await attach(args(), first.requestState)).result.structuredContent.uploaded).toBe(true)
    expect(reportError).toHaveBeenCalledTimes(1)
  })

  test("rejects the last call if its arguments, user or state changed", async () => {
    const first = (await attach()).result
    await send(first)

    for (const changed of [args({ propertyId: "ana-2" }), args({ setAsCover: true }), args({}, { id: "file-2" })]) {
      expect((await attach(changed, first.requestState)).result.isError).toBe(true)
    }
    expect((await attach(args(), first.requestState, { user: "beto" })).error.code).toBe(-32602)
    expect((await attach(args(), `${first.requestState}x`)).error.code).toBe(-32602)
    expect(addPropertyPhoto).not.toHaveBeenCalled()
  })

  test("refuses before the upload what it already knows won't work", async () => {
    const refused = async (toolArgs: ReturnType<typeof args>, options?: Options) => {
      const { result } = await attach(toolArgs, undefined, options)
      expect(result.isError).toBe(true)
      return result.content[0].text as string
    }

    expect(await refused(args(), { user: "beto" })).toContain("No encontramos esa propiedad")
    expect(await refused(args({}, { mimeType: "application/pdf" }))).toContain("no es una imagen")
    expect(await refused(args({}, { size: 0 }))).toContain("vacío")
    expect(await refused(args({}, { size: MAX_UPLOAD_BYTES + 1 }))).toContain("/dashboard/properties/ana-1/edit")
    images = Array.from({ length: FREE_PHOTO_LIMIT }, (_, i) => `https://blob/${i}.jpg`)
    expect(await refused(args())).toContain(`máximo ${FREE_PHOTO_LIMIT} fotos`)
  })

  test("accepts a file whose type Claude couldn't tell", async () => {
    const { result } = await attach(args({}, { mimeType: "application/octet-stream" }))
    expect(result.resultType).toBe("input_required")
  })

  test("tells an app that can't send files which capability is missing", async () => {
    const { status, error } = await attach(args(), undefined, { uploads: false })
    expect(status).toBe(400)
    expect(error).toMatchObject({
      code: -32021,
      data: { requiredCapabilities: { extensions: { [FILES]: { upload: {} } } } },
    })
  })
})
