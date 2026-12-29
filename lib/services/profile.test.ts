import { afterAll, beforeEach, describe, expect, mock, spyOn, test } from "bun:test"
import * as blob from "@vercel/blob"
import * as publicCache from "@/lib/public-cache"
import * as agentSlug from "@/lib/agent-slug"
import { OptionalWhatsappSchema, saveWhatsappIfMissing, toggleProfilePublished, updateBrandColor, updateProfile } from "./profile"
import type { Db } from "./types"

const mockInvalidate = spyOn(publicCache, "invalidatePublicListings").mockImplementation(() => {})
const mockDel = spyOn(blob, "del").mockImplementation(() => Promise.resolve())
const mockEnsureAgentSlug = spyOn(agentSlug, "ensureAgentSlug").mockImplementation(() => Promise.resolve("luis"))

afterAll(() => {
  for (const spy of [mockInvalidate, mockDel, mockEnsureAgentSlug]) spy.mockRestore()
})

const db = {
  user: {
    findUnique: mock((...args: unknown[]) => {
      void args
      return Promise.resolve<unknown>(null)
    }),
    update: mock((...args: unknown[]) => {
      void args
      return Promise.resolve({})
    }),
    updateMany: mock((...args: unknown[]) => {
      void args
      return Promise.resolve({ count: 1 })
    }),
  },
}
const fakeDb = db as unknown as Db

const BLOB_URL = "https://abc.public.blob.vercel-storage.com/old.jpg"

const validProfile = {
  name: "Luis Ramírez",
  image: "",
  previousImage: "",
  location: "",
  bio: "",
  bioEn: "",
  phone: "",
  phoneIsWhatsapp: "false",
  instagram: "",
  facebook: "",
  tiktok: "",
  linkedin: "",
  youtube: "",
  brandColor: "#0a0a0a",
}

function lastUpdate() {
  return db.user.update.mock.calls.at(-1)?.[0] as { where: unknown; data: Record<string, unknown> }
}

beforeEach(() => {
  db.user.findUnique.mockClear()
  db.user.update.mockClear()
  db.user.updateMany.mockClear()
  db.user.updateMany.mockImplementation(() => Promise.resolve({ count: 1 }))
  db.user.findUnique.mockImplementation(() => Promise.resolve(null))
  for (const spy of [mockInvalidate, mockDel, mockEnsureAgentSlug]) spy.mockClear()
})

describe("updateProfile", () => {
  test("rejects invalid input without writing", async () => {
    const result = await updateProfile("u1", { ...validProfile, name: "  " }, fakeDb)
    expect(result).toEqual({ success: false, error: "El nombre no puede estar vacío." })
    expect(db.user.update).not.toHaveBeenCalled()
    expect(mockInvalidate).not.toHaveBeenCalled()
  })

  test("stores empty optional fields as null and invalidates the public cache", async () => {
    const result = await updateProfile("u1", validProfile, fakeDb)
    expect(result.success).toBe(true)
    const { where, data } = lastUpdate()
    expect(where).toEqual({ id: "u1" })
    expect(data).toMatchObject({ image: null, location: null, bio: null, phone: null, phoneIsWhatsapp: false })
    expect(mockInvalidate).toHaveBeenCalledTimes(1)
  })

  test("sanitizes the phone and stores the bare social handle", async () => {
    await updateProfile("u1", {
      ...validProfile,
      phone: "+573001234567",
      phoneIsWhatsapp: "true",
      instagram: "https://instagram.com/luis.inmo",
    }, fakeDb)
    const { data } = lastUpdate()
    expect(data.phone).toBe("3001234567")
    expect(data.phoneIsWhatsapp).toBe(true)
    expect(data.instagram).toBe("luis.inmo")
  })

  test("deletes the replaced blob avatar", async () => {
    await updateProfile("u1", { ...validProfile, image: "https://example.com/new.jpg", previousImage: BLOB_URL }, fakeDb)
    expect(mockDel).toHaveBeenCalledWith(BLOB_URL)
  })

  test("keeps the avatar blob when the image didn't change", async () => {
    await updateProfile("u1", { ...validProfile, image: BLOB_URL, previousImage: BLOB_URL }, fakeDb)
    expect(mockDel).not.toHaveBeenCalled()
  })

  test("still saves when the old avatar can't be deleted", async () => {
    mockDel.mockImplementationOnce(() => Promise.reject(new Error("blob down")))
    const result = await updateProfile("u1", { ...validProfile, previousImage: BLOB_URL }, fakeDb)
    expect(result.success).toBe(true)
    expect(db.user.update).toHaveBeenCalled()
  })
})

describe("updateBrandColor", () => {
  test("rejects a color that isn't hex", async () => {
    const result = await updateBrandColor("u1", "red", fakeDb)
    expect(result).toEqual({ success: false, error: "Color inválido." })
    expect(db.user.update).not.toHaveBeenCalled()
  })

  test("stores a valid color", async () => {
    const result = await updateBrandColor("u1", " #ff0000 ", fakeDb)
    expect(result.success).toBe(true)
    expect(lastUpdate()).toEqual({ where: { id: "u1" }, data: { brandColor: "#ff0000" } })
  })
})

describe("toggleProfilePublished", () => {
  test("ensures the agent slug and publishes an unpublished profile", async () => {
    db.user.findUnique.mockImplementation(() => Promise.resolve({ profilePublished: false }))
    const result = await toggleProfilePublished({ id: "u1", name: "Luis" }, fakeDb)
    expect(mockEnsureAgentSlug).toHaveBeenCalledWith("u1", "Luis", fakeDb)
    expect(result).toEqual({ success: true, published: true })
    expect(lastUpdate().data).toEqual({ profilePublished: true })
    expect(mockInvalidate).toHaveBeenCalledTimes(1)
  })

  test("unpublishes a published profile", async () => {
    db.user.findUnique.mockImplementation(() => Promise.resolve({ profilePublished: true }))
    const result = await toggleProfilePublished({ id: "u1", name: "Luis" }, fakeDb)
    expect(result).toEqual({ success: true, published: false })
  })
})

describe("OptionalWhatsappSchema", () => {
  test("accepts an empty value", () => {
    expect(OptionalWhatsappSchema.parse("")).toBe("")
  })

  test("sanitizes a pasted international number to the 10 local digits", () => {
    expect(OptionalWhatsappSchema.parse("+57 300 123 4567")).toBe("3001234567")
  })

  test("rejects a number that is not 10 digits", () => {
    const result = OptionalWhatsappSchema.safeParse("300123")
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error.issues[0].message).toMatch(/10 dígitos/)
  })
})

describe("saveWhatsappIfMissing", () => {
  test("fills an empty phone as WhatsApp and invalidates the public cache", async () => {
    expect(await saveWhatsappIfMissing("u1", "3001234567", fakeDb)).toBe(true)
    expect(db.user.updateMany).toHaveBeenCalledWith({
      where: { id: "u1", OR: [{ phone: null }, { phone: "" }] },
      data: { phone: "3001234567", phoneIsWhatsapp: true },
    })
    expect(mockInvalidate).toHaveBeenCalledTimes(1)
  })

  test("leaves an existing phone untouched", async () => {
    db.user.updateMany.mockImplementation(() => Promise.resolve({ count: 0 }))
    expect(await saveWhatsappIfMissing("u1", "3001234567", fakeDb)).toBe(false)
    expect(mockInvalidate).not.toHaveBeenCalled()
  })
})
