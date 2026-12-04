import { beforeEach, describe, expect, mock, test } from "bun:test"
import { NextRequest } from "next/server"

type Session = { user: { id: string } } | null

const mockGetSession = mock(() => Promise.resolve<Session>(null))
mock.module("@/lib/auth", () => ({
  getSession: mockGetSession,
  auth: { api: {} },
}))

type RenderInput = {
  watermark: boolean
  publicPath: string | null
  photos: string[]
  agent: { phone: string | null }
  options: { template: string; include: string[]; accentColor: string }
  property: { price: number; landArea: null }
}
const mockRenderFlyerJpeg = mock((input: RenderInput) => {
  void input
  return Promise.resolve(Buffer.from("fake-jpeg-bytes"))
})
const mockImageBufferAsDataUrl = mock((...args: [Buffer, number, number?]) => {
  void args
  return Promise.resolve<string | null>("data:image/jpeg;base64,AAAA")
})
// mock.module() is process-wide: keep every export another route imports.
mock.module("@/lib/flyer", () => ({
  renderFlyerJpeg: mockRenderFlyerJpeg,
  imageBufferAsDataUrl: mockImageBufferAsDataUrl,
  generateFlyerJpeg: mock(() => Promise.resolve(Buffer.from(""))),
  FLYER_RENDER_VERSION: "v1",
}))

const { POST } = await import("./route")

const FIELDS = {
  template: "clasica",
  title: "Apartamento con vista",
  type: "apartment",
  transactionType: "sale",
  price: "650000000",
  city: "Medellín",
}

function makeRequest({
  fields = FIELDS as Record<string, string>,
  photos = [] as File[],
  cookie,
}: { fields?: Record<string, string>; photos?: File[]; cookie?: string } = {}): NextRequest {
  const form = new FormData()
  for (const [k, v] of Object.entries(fields)) form.set(k, v)
  for (const p of photos) form.append("photos", p)
  const headers = cookie ? { cookie } : undefined
  return new NextRequest("https://conexory.com/api/flyer-generator", { method: "POST", body: form, headers })
}

function photo(name = "a.jpg", size = 10, type = "image/jpeg") {
  return new File([new Uint8Array(size)], name, { type })
}

function lastRender(): RenderInput {
  return mockRenderFlyerJpeg.mock.calls.at(-1)![0]
}

beforeEach(() => {
  mockGetSession.mockClear()
  mockGetSession.mockImplementation(() => Promise.resolve(null))
  mockRenderFlyerJpeg.mockClear()
  mockImageBufferAsDataUrl.mockClear()
})

describe("POST /api/flyer-generator", () => {
  test("renders a watermarked flyer for an anonymous visitor without looking up a session", async () => {
    const res = await POST(makeRequest({ photos: [photo()] }))
    expect(res.status).toBe(200)
    expect(res.headers.get("Content-Type")).toBe("image/jpeg")
    expect(res.headers.get("X-Flyer-Watermark")).toBe("1")
    expect(mockGetSession).not.toHaveBeenCalled()
    const input = lastRender()
    expect(input.watermark).toBe(true)
    expect(input.publicPath).toBeNull()
    expect(input.photos).toHaveLength(1)
    expect(mockImageBufferAsDataUrl.mock.calls[0]).toEqual([expect.any(Buffer), 1400, 40_000_000])
    expect(input.property.price).toBe(650000000)
    expect(Buffer.from(await res.arrayBuffer()).toString()).toBe("fake-jpeg-bytes")
  })

  test("remembers the tool as the signup source for anonymous visitors", async () => {
    const res = await POST(makeRequest())
    expect(res.headers.get("set-cookie")).toContain("signup_source=flyer_tool")
  })

  test("doesn't overwrite an existing signup source", async () => {
    const res = await POST(makeRequest({ cookie: "signup_source=property_page" }))
    expect(res.headers.get("set-cookie")).toBeNull()
  })

  test("drops the watermark for a signed-in agent", async () => {
    mockGetSession.mockImplementation(() => Promise.resolve({ user: { id: "u1" } }))
    const res = await POST(makeRequest({ cookie: "better-auth.session_token=abc" }))
    expect(res.headers.get("X-Flyer-Watermark")).toBe("0")
    expect(lastRender().watermark).toBe(false)
    expect(res.headers.get("set-cookie")).toBeNull()
  })

  test("keeps the watermark when the session cookie is stale", async () => {
    const res = await POST(makeRequest({ cookie: "better-auth.session_token=stale" }))
    expect(mockGetSession).toHaveBeenCalledTimes(1)
    expect(res.headers.get("X-Flyer-Watermark")).toBe("1")
  })

  test("shows contact and description only when filled in", async () => {
    await POST(makeRequest({ fields: { ...FIELDS, phone: "300 123 4567", description: "Linda" } }))
    expect(lastRender().agent.phone).toBe("3001234567")
    expect(lastRender().options.include).toEqual(["precio", "caracteristicas", "descripcion", "contacto"])
  })

  test("returns 400 with the first validation message", async () => {
    const res = await POST(makeRequest({ fields: { ...FIELDS, price: "abc" } }))
    expect(res.status).toBe(400)
    expect((await res.json()).error).toContain("precio")
    expect(mockRenderFlyerJpeg).not.toHaveBeenCalled()
  })

  test("rejects templates outside the public selection", async () => {
    const res = await POST(makeRequest({ fields: { ...FIELDS, template: "brutalist" } }))
    expect(res.status).toBe(400)
  })

  test("rejects more photos than the template allows", async () => {
    const res = await POST(makeRequest({ fields: { ...FIELDS, template: "poster" }, photos: [photo(), photo("b.jpg")] }))
    expect(res.status).toBe(400)
  })

  test("rejects files that aren't images or are too heavy", async () => {
    expect((await POST(makeRequest({ photos: [photo("a.pdf", 10, "application/pdf")] }))).status).toBe(400)
    expect((await POST(makeRequest({ photos: [photo("a.jpg", 1_600_000)] }))).status).toBe(400)
  })

  test("rejects an oversized body before parsing it", async () => {
    const req = new NextRequest("https://conexory.com/api/flyer-generator", {
      method: "POST",
      body: "x",
      headers: { "content-length": "5000000" },
    })
    expect((await POST(req)).status).toBe(413)
  })

  test("skips photos that can't be decoded", async () => {
    mockImageBufferAsDataUrl.mockImplementationOnce(() => Promise.resolve(null))
    await POST(makeRequest({ photos: [photo(), photo("b.jpg")] }))
    expect(lastRender().photos).toHaveLength(1)
  })
})
