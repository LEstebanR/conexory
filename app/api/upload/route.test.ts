import { afterAll, describe, test, expect, mock, spyOn } from "bun:test"
import * as propertyPhotos from "@/lib/property-photos"

const mockGetSession = mock(() =>
  Promise.resolve<{ user: { id: string } } | null>({ user: { id: "user-1" } })
)

mock.module("@/lib/auth", () => ({
  getSession: mockGetSession,
  auth: { api: {} },
}))

// next/headers is mocked globally in test-setup.ts

const optimizePhoto = spyOn(propertyPhotos, "optimizePhoto").mockResolvedValue(Buffer.from("fake-jpeg"))
const storePhoto = spyOn(propertyPhotos, "storePhoto").mockResolvedValue("https://blob.example.com/img.jpg")

afterAll(() => {
  optimizePhoto.mockRestore()
  storePhoto.mockRestore()
})

// next/server (NextResponse.json) is mocked globally in test-setup.ts

const { POST } = await import("./route")

function makeRequest(file?: { name: string; type: string; size: number; arrayBuffer(): Promise<ArrayBuffer> } | null): Request {
  const formData: FormData = {
    get: (key: string) => (key === "file" && file !== undefined ? file : null),
  } as unknown as FormData
  return { formData: () => Promise.resolve(formData) } as unknown as Request
}

const validFile = {
  name: "photo.jpg",
  type: "image/jpeg",
  size: 1024,
  arrayBuffer: () => Promise.resolve(new ArrayBuffer(4)),
}

describe("POST /api/upload", () => {
  test("returns 401 when unauthenticated", async () => {
    mockGetSession.mockImplementation(() => Promise.resolve(null))
    const res = await POST(makeRequest(validFile))
    expect(res.status).toBe(401)
    mockGetSession.mockImplementation(() => Promise.resolve({ user: { id: "user-1" } }))
  })

  test("returns 400 when no file is provided", async () => {
    const res = await POST(makeRequest(null))
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBeDefined()
  })

  test("returns 400 for non-image MIME type", async () => {
    const pdf = { ...validFile, type: "application/pdf" }
    const res = await POST(makeRequest(pdf))
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBeDefined()
  })

  test("returns 400 when file exceeds 20 MB", async () => {
    const bigFile = { ...validFile, size: 21 * 1024 * 1024 }
    const res = await POST(makeRequest(bigFile))
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toMatch(/20/)
  })

  test("returns 200 with blob url for a valid image", async () => {
    const res = await POST(makeRequest(validFile))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.url).toBe("https://blob.example.com/img.jpg")
  })

  test("stores the optimized photo under the agent's folder", async () => {
    storePhoto.mockClear()
    await POST(makeRequest(validFile))
    expect(storePhoto).toHaveBeenCalledWith("user-1", Buffer.from("fake-jpeg"))
  })

  test("returns 400 when the file isn't a readable image", async () => {
    optimizePhoto.mockRejectedValueOnce(new propertyPhotos.PhotoError("No pudimos leer esa imagen."))
    const res = await POST(makeRequest(validFile))
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe("No pudimos leer esa imagen.")
  })

  test("doesn't hide a storage failure as an invalid image", async () => {
    storePhoto.mockRejectedValueOnce(new Error("blob down"))
    await expect(POST(makeRequest(validFile))).rejects.toThrow("blob down")
  })
})
