import { afterAll, beforeEach, describe, expect, mock, spyOn, test } from "bun:test"
import * as blob from "@vercel/blob"
import * as publicCache from "@/lib/public-cache"
import * as onboardingServer from "@/lib/onboarding-server"
import * as analytics from "@/lib/analytics"
import * as lifecycle from "@/lib/lifecycle"
import { FREE_PHOTO_LIMIT, FREE_PROPERTY_LIMIT, PINNED_LIMIT, PRO_PROPERTY_LIMIT } from "@/lib/plans"
import {
  createProperty,
  deleteProperty,
  findOwnedProperty,
  patchProperty,
  propertyInputFrom,
  setPublished,
  setShowContact,
  togglePinned,
  updateProperty,
} from "./properties"
import type { Actor, Db } from "./types"

const mockInvalidate = spyOn(publicCache, "invalidatePublicListings").mockImplementation(() => {})
const mockDel = spyOn(blob, "del").mockImplementation(() => Promise.resolve())
const mockSetOnboardingFlag = spyOn(onboardingServer, "setOnboardingFlag").mockImplementation(() => Promise.resolve(false))
const mockTrackEvent = spyOn(analytics, "trackEvent").mockImplementation(() => Promise.resolve())
const mockNotifyLimit = spyOn(lifecycle, "notifyIfReachedFreeLimit").mockImplementation(() => Promise.resolve())

afterAll(() => {
  for (const spy of [mockInvalidate, mockDel, mockSetOnboardingFlag, mockTrackEvent, mockNotifyLimit]) spy.mockRestore()
})

const db = {
  property: {
    count: mock((...args: unknown[]) => {
      void args
      return Promise.resolve(0)
    }),
    findFirst: mock((...args: unknown[]) => {
      void args
      return Promise.resolve<unknown>(null)
    }),
    findUnique: mock((...args: unknown[]) => {
      void args
      return Promise.resolve<unknown>(null)
    }),
    create: mock((...args: unknown[]) => {
      void args
      return Promise.resolve({ id: "prop-1" })
    }),
    update: mock((...args: unknown[]) => {
      void args
      return Promise.resolve({})
    }),
    delete: mock((...args: unknown[]) => {
      void args
      return Promise.resolve({})
    }),
  },
}
const fakeDb = db as unknown as Db

const freeUser: Actor = { id: "u1", isPremium: false, role: "user" }
const proUser: Actor = { id: "u1", isPremium: true, role: "user" }
const admin: Actor = { id: "u1", isPremium: false, role: "admin" }

const validInput = {
  title: "Apartamento en Laureles",
  type: "apartment",
  transactionType: "sale",
  price: "350000000",
  state: "Antioquia",
  city: "Medellín",
  neighborhood: "Laureles",
  area: "65",
  landArea: "",
  bedrooms: "2",
  bathrooms: "2",
  parking: "1",
  description: "Bonito apartamento",
  images: ["https://example.com/a.jpg"],
  videoUrl: "",
  showContact: false,
  gatedCommunity: false,
}

const photos = (n: number) => Array.from({ length: n }, (_, i) => `https://example.com/${i}.jpg`)

function lastCallArg(fn: { mock: { calls: unknown[][] } }) {
  return fn.mock.calls.at(-1)?.[0] as Record<string, Record<string, unknown>>
}

beforeEach(() => {
  for (const fn of Object.values(db.property)) fn.mockClear()
  db.property.count.mockImplementation(() => Promise.resolve(0))
  db.property.findUnique.mockImplementation(() => Promise.resolve(null))
  db.property.findFirst.mockImplementation(() => Promise.resolve(null))
  for (const spy of [mockInvalidate, mockDel, mockSetOnboardingFlag, mockTrackEvent, mockNotifyLimit]) spy.mockClear()
  mockSetOnboardingFlag.mockImplementation(() => Promise.resolve(false))
})

describe("findOwnedProperty", () => {
  test("scopes the lookup to the owner", async () => {
    db.property.findFirst.mockImplementationOnce(() => Promise.resolve({ id: "p1" }))

    expect(await findOwnedProperty("u1", "p1", fakeDb)).toEqual({ id: "p1" } as never)
    expect(db.property.findFirst.mock.calls.at(-1)?.[0]).toMatchObject({ where: { id: "p1", userId: "u1" } })
  })
})

describe("createProperty", () => {
  test("rejects invalid input without touching the database", async () => {
    const result = await createProperty(freeUser, { ...validInput, title: "" }, fakeDb)
    expect(result.success).toBe(false)
    expect(db.property.create).not.toHaveBeenCalled()
    expect(mockInvalidate).not.toHaveBeenCalled()
  })

  test("enforces the Free photo limit", async () => {
    const result = await createProperty(freeUser, { ...validInput, images: photos(FREE_PHOTO_LIMIT + 1) }, fakeDb)
    expect(result).toEqual({ success: false, error: `Tu plan permite máximo ${FREE_PHOTO_LIMIT} fotos por propiedad.` })
  })

  test("lets Pro go past the Free photo limit", async () => {
    const result = await createProperty(proUser, { ...validInput, images: photos(FREE_PHOTO_LIMIT + 1) }, fakeDb)
    expect(result.success).toBe(true)
  })

  test("blocks a Free user at the active-property limit", async () => {
    db.property.count.mockImplementation(() => Promise.resolve(FREE_PROPERTY_LIMIT))
    const result = await createProperty(freeUser, validInput, fakeDb)
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error).toContain(`${PRO_PROPERTY_LIMIT} propiedades`)
    if (!result.success) expect(result.code).toBe("plan_limit")
    expect(db.property.create).not.toHaveBeenCalled()
  })

  test("gives an admin the Pro limit", async () => {
    db.property.count.mockImplementation(() => Promise.resolve(FREE_PROPERTY_LIMIT))
    const result = await createProperty(admin, validInput, fakeDb)
    expect(result.success).toBe(true)
  })

  test("blocks a Pro user at the Pro limit", async () => {
    db.property.count.mockImplementation(() => Promise.resolve(PRO_PROPERTY_LIMIT))
    const result = await createProperty(proUser, validInput, fakeDb)
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error).toContain("plan Pro")
  })

  test("creates the property under the actor with a fresh slug and invalidates the public cache", async () => {
    db.property.findUnique
      .mockImplementationOnce(() => Promise.resolve({ id: "taken" }))
      .mockImplementationOnce(() => Promise.resolve(null))

    const result = await createProperty(freeUser, validInput, fakeDb)

    expect(result.success).toBe(true)
    const { data } = lastCallArg(db.property.create)
    expect(data.userId).toBe("u1")
    expect(data.slug).toMatch(/^[a-z0-9]{7}$/)
    if (result.success) expect(result.slug).toBe(data.slug as string)
    expect(db.property.findUnique).toHaveBeenCalledTimes(2)
    expect(mockInvalidate).toHaveBeenCalledTimes(1)
  })

  test("gives up when no unique slug is found", async () => {
    db.property.findUnique.mockImplementation(() => Promise.resolve({ id: "taken" }))
    await expect(createProperty(freeUser, validInput, fakeDb)).rejects.toThrow("No se pudo generar un slug único")
    expect(db.property.create).not.toHaveBeenCalled()
  })

  test("tracks the first property only when the onboarding flag was just set", async () => {
    mockSetOnboardingFlag.mockImplementation(() => Promise.resolve(true))
    await createProperty(freeUser, validInput, fakeDb)
    expect(mockTrackEvent).toHaveBeenCalledWith("u1", "first_property_created")

    mockTrackEvent.mockClear()
    mockSetOnboardingFlag.mockImplementation(() => Promise.resolve(false))
    await createProperty(freeUser, validInput, fakeDb)
    expect(mockTrackEvent).not.toHaveBeenCalled()
  })

  test("still succeeds when the onboarding flag write fails", async () => {
    mockSetOnboardingFlag.mockImplementation(() => Promise.reject(new Error("db down")))
    const result = await createProperty(freeUser, validInput, fakeDb)
    expect(result.success).toBe(true)
    expect(mockTrackEvent).not.toHaveBeenCalled()
  })

  test("hands the post-create active count to the limit notification", async () => {
    db.property.count.mockImplementation(() => Promise.resolve(2))
    await createProperty(freeUser, validInput, fakeDb)
    expect(mockNotifyLimit).toHaveBeenCalledWith("u1", 3, false)
  })
})

describe("updateProperty", () => {
  test("enforces the photo limit before reading the property", async () => {
    const result = await updateProperty(freeUser, "p1", { ...validInput, images: photos(FREE_PHOTO_LIMIT + 1) }, fakeDb)
    expect(result.success).toBe(false)
    expect(db.property.findUnique).not.toHaveBeenCalled()
  })

  test("scopes the update to the actor and invalidates the public cache", async () => {
    await updateProperty(freeUser, "p1", validInput, fakeDb)
    expect(lastCallArg(db.property.update).where).toEqual({ id: "p1", userId: "u1" })
    expect(mockInvalidate).toHaveBeenCalledTimes(1)
  })

  test("keeps the old price as previousPrice when the price drops", async () => {
    db.property.findUnique.mockImplementation(() => Promise.resolve({ price: 400000000 }))
    await updateProperty(freeUser, "p1", validInput, fakeDb)
    expect(lastCallArg(db.property.update).data.previousPrice).toBe(400000000)
  })

  test("clears previousPrice when the price goes up", async () => {
    db.property.findUnique.mockImplementation(() => Promise.resolve({ price: 300000000 }))
    await updateProperty(freeUser, "p1", validInput, fakeDb)
    expect(lastCallArg(db.property.update).data.previousPrice).toBeNull()
  })
})

describe("patchProperty", () => {
  const discounted = {
    id: "p1",
    slug: "abc1234",
    published: true,
    title: "Apartamento en Laureles",
    titleEn: null,
    type: "apartment",
    transactionType: "sale",
    price: { toNumber: () => 300_000_000 },
    state: "Antioquia",
    city: "Medellín",
    neighborhood: "Laureles",
    area: 65,
    landArea: null,
    gatedCommunity: false,
    bedrooms: 2,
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
  const lastUpdate = () => db.property.update.mock.calls.at(-1)?.[0] as { where: unknown; data: Record<string, unknown> }

  beforeEach(() => {
    db.property.findFirst.mockImplementation(() => Promise.resolve(discounted))
  })

  test("refuses another agent's property", async () => {
    db.property.findFirst.mockImplementation(() => Promise.resolve(null))
    const result = await patchProperty(freeUser, "p1", { description: "x" }, fakeDb)
    expect(result).toEqual({ success: false, error: "Propiedad no encontrada" })
    expect(db.property.update).not.toHaveBeenCalled()
  })

  test("editing the description of a discounted property writes only the description", async () => {
    const result = await patchProperty(freeUser, "p1", { description: "Recién remodelado" }, fakeDb)

    expect(result).toEqual({ success: true })
    expect(lastUpdate()).toEqual({ where: { id: "p1", userId: "u1" }, data: { description: "Recién remodelado" } })
    expect(mockInvalidate).toHaveBeenCalled()
  })

  test("sending the same price leaves previousPrice alone", async () => {
    await patchProperty(freeUser, "p1", { price: "300000000", bedrooms: "3" }, fakeDb)
    expect(lastUpdate().data).toEqual({ bedrooms: 3 })
  })

  test("a lower price keeps the old one as previousPrice", async () => {
    await patchProperty(freeUser, "p1", { price: "280000000" }, fakeDb)
    expect(lastUpdate().data).toEqual({ price: 280_000_000, previousPrice: discounted.price })
  })

  test("a higher price clears previousPrice", async () => {
    await patchProperty(freeUser, "p1", { price: "320000000" }, fakeDb)
    expect(lastUpdate().data).toEqual({ price: 320_000_000, previousPrice: null })
  })

  test("clearing an optional field writes null", async () => {
    await patchProperty(freeUser, "p1", { neighborhood: "" }, fakeDb)
    expect(lastUpdate().data).toEqual({ neighborhood: null })
  })

  test("validates the merged property, not just the patch", async () => {
    db.property.findFirst.mockImplementation(() =>
      Promise.resolve({ ...discounted, englishAvailable: true, titleEn: "Flat", descriptionEn: "Nice" }),
    )
    const result = await patchProperty(freeUser, "p1", { description: "" }, fakeDb)
    expect(result.success).toBe(false)
    expect(db.property.update).not.toHaveBeenCalled()
  })

  test("after a downgrade, a property over the Free photo limit can still be edited", async () => {
    const photos = Array.from({ length: FREE_PHOTO_LIMIT + 5 }, (_, i) => `https://blob/${i}.jpg`)
    db.property.findFirst.mockImplementation(() => Promise.resolve({ ...discounted, images: photos }))

    const result = await patchProperty(freeUser, "p1", { description: "Recién pintado" }, fakeDb)

    expect(result).toEqual({ success: true })
    expect(lastUpdate().data).toEqual({ description: "Recién pintado" })
  })

  test("a gallery change still has to respect the plan's photo limit", async () => {
    const photos = Array.from({ length: FREE_PHOTO_LIMIT + 1 }, (_, i) => `https://blob/${i}.jpg`)

    const result = await patchProperty(freeUser, "p1", { images: photos }, fakeDb)

    expect(result).toEqual({ success: false, error: `Tu plan permite máximo ${FREE_PHOTO_LIMIT} fotos por propiedad.` })
    expect(db.property.update).not.toHaveBeenCalled()
  })

  test("does nothing when nothing changes", async () => {
    const result = await patchProperty(freeUser, "p1", { price: "300000000" }, fakeDb)
    expect(result).toEqual({ success: true })
    expect(db.property.update).not.toHaveBeenCalled()
  })

  test("propertyInputFrom round-trips the stored property into the form's shape", () => {
    expect(propertyInputFrom(discounted as never)).toMatchObject({
      price: "300000000",
      area: "65",
      landArea: "",
      titleEn: "",
      images: discounted.images,
      latitude: 6.24,
    })
  })
})

describe("setPublished", () => {
  test("unpublishes without checking the limit or notifying", async () => {
    const result = await setPublished(freeUser, "p1", false, fakeDb)
    expect(result.success).toBe(true)
    expect(db.property.count).not.toHaveBeenCalled()
    expect(mockNotifyLimit).not.toHaveBeenCalled()
    expect(mockInvalidate).toHaveBeenCalledTimes(1)
  })

  test("excludes the property itself from the active count", async () => {
    await setPublished(freeUser, "p1", true, fakeDb)
    expect(lastCallArg(db.property.count).where).toEqual({ userId: "u1", published: true, id: { not: "p1" } })
  })

  test("blocks publishing past the Free limit", async () => {
    db.property.count.mockImplementation(() => Promise.resolve(FREE_PROPERTY_LIMIT))
    const result = await setPublished(freeUser, "p1", true, fakeDb)
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error).toContain("Actualiza a Pro")
    if (!result.success) expect(result.code).toBe("plan_limit")
    expect(db.property.update).not.toHaveBeenCalled()
    expect(mockInvalidate).not.toHaveBeenCalled()
  })

  test("blocks publishing past the Pro limit", async () => {
    db.property.count.mockImplementation(() => Promise.resolve(PRO_PROPERTY_LIMIT))
    const result = await setPublished(proUser, "p1", true, fakeDb)
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error).toContain("plan Pro")
  })

  test("publishes and notifies with the post-publish count", async () => {
    db.property.count.mockImplementation(() => Promise.resolve(2))
    const result = await setPublished(freeUser, "p1", true, fakeDb)
    expect(result.success).toBe(true)
    expect(lastCallArg(db.property.update)).toEqual({ where: { id: "p1", userId: "u1" }, data: { published: true } })
    expect(mockNotifyLimit).toHaveBeenCalledWith("u1", 3, false)
  })
})

describe("togglePinned", () => {
  test("returns an error when the property isn't the actor's", async () => {
    const result = await togglePinned(freeUser, "p1", fakeDb)
    expect(result).toEqual({ success: false, error: "Propiedad no encontrada" })
    expect(db.property.update).not.toHaveBeenCalled()
  })

  test("blocks pinning past the pinned limit", async () => {
    db.property.findUnique.mockImplementation(() => Promise.resolve({ pinnedAt: null }))
    db.property.count.mockImplementation(() => Promise.resolve(PINNED_LIMIT))
    const result = await togglePinned(freeUser, "p1", fakeDb)
    expect(result.success).toBe(false)
    expect(db.property.update).not.toHaveBeenCalled()
  })

  test("pins an unpinned property", async () => {
    db.property.findUnique.mockImplementation(() => Promise.resolve({ pinnedAt: null }))
    const result = await togglePinned(freeUser, "p1", fakeDb)
    expect(result).toEqual({ success: true, pinned: true })
    expect(lastCallArg(db.property.update).data.pinnedAt).toBeInstanceOf(Date)
    expect(mockInvalidate).toHaveBeenCalledTimes(1)
  })

  test("unpins without checking the limit", async () => {
    db.property.findUnique.mockImplementation(() => Promise.resolve({ pinnedAt: new Date() }))
    const result = await togglePinned(freeUser, "p1", fakeDb)
    expect(result).toEqual({ success: true, pinned: false })
    expect(db.property.count).not.toHaveBeenCalled()
    expect(lastCallArg(db.property.update).data.pinnedAt).toBeNull()
  })
})

describe("setShowContact", () => {
  test("updates the actor's property and invalidates the public cache", async () => {
    await setShowContact(freeUser, "p1", true, fakeDb)
    expect(lastCallArg(db.property.update)).toEqual({ where: { id: "p1", userId: "u1" }, data: { showContact: true } })
    expect(mockInvalidate).toHaveBeenCalledTimes(1)
  })
})

describe("deleteProperty", () => {
  test("returns an error when the property isn't the actor's", async () => {
    const result = await deleteProperty(freeUser, "p1", fakeDb)
    expect(result).toEqual({ success: false, error: "Propiedad no encontrada" })
    expect(db.property.delete).not.toHaveBeenCalled()
  })

  test("deletes the images, then the property, then invalidates", async () => {
    db.property.findUnique.mockImplementation(() => Promise.resolve({ images: ["https://blob/a.jpg"] }))
    const result = await deleteProperty(freeUser, "p1", fakeDb)
    expect(result.success).toBe(true)
    expect(mockDel).toHaveBeenCalledWith(["https://blob/a.jpg"])
    expect(lastCallArg(db.property.delete).where).toEqual({ id: "p1", userId: "u1" })
    expect(mockInvalidate).toHaveBeenCalledTimes(1)
  })

  test("skips the blob deletion when there are no images", async () => {
    db.property.findUnique.mockImplementation(() => Promise.resolve({ images: [] }))
    await deleteProperty(freeUser, "p1", fakeDb)
    expect(mockDel).not.toHaveBeenCalled()
    expect(db.property.delete).toHaveBeenCalled()
  })

  test("keeps the property when the blob deletion fails", async () => {
    db.property.findUnique.mockImplementation(() => Promise.resolve({ images: ["https://blob/a.jpg"] }))
    mockDel.mockImplementationOnce(() => Promise.reject(new Error("blob down")))
    await expect(deleteProperty(freeUser, "p1", fakeDb)).rejects.toThrow("blob down")
    expect(db.property.delete).not.toHaveBeenCalled()
    expect(mockInvalidate).not.toHaveBeenCalled()
  })
})
