import { afterAll, beforeEach, describe, expect, mock, spyOn, test } from "bun:test"
import * as blob from "@vercel/blob"
import * as publicCache from "@/lib/public-cache"
import * as onboardingServer from "@/lib/onboarding-server"
import * as analytics from "@/lib/analytics"
import * as lifecycle from "@/lib/lifecycle"
import { FREE_PHOTO_LIMIT, FREE_PROPERTY_LIMIT, PINNED_LIMIT, PRO_PHOTO_LIMIT, PRO_PROPERTY_LIMIT } from "@/lib/plans"
import * as propertyPhotos from "@/lib/property-photos"
import * as reporting from "@/lib/report-error"
import {
  addPropertyPhoto,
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

describe("addPropertyPhoto", () => {
  const optimizePhoto = spyOn(propertyPhotos, "optimizePhoto")
  const storePhoto = spyOn(propertyPhotos, "storePhoto")
  const reportError = spyOn(reporting, "reportError")
  const NEW_URL = "https://blob/new.jpg"
  const loadPhoto = mock(() => Promise.resolve(new Uint8Array([1])))

  // Behaves like the row: updateMany only writes if the gallery is still the expected one.
  function galleryDb(initial: string[], onUpdate: (state: { images: string[] }) => void = () => {}) {
    const state = { images: initial }
    const findFirst = mock(({ where }: { where: { id: string; userId: string } }) =>
      Promise.resolve(where.userId === "u1" && where.id === "p1" ? { images: state.images } : null),
    )
    const updateMany = mock(
      ({ where, data }: { where: { images: { equals: string[] } }; data: { images: string[] } }) => {
        onUpdate(state)
        if (JSON.stringify(where.images.equals) !== JSON.stringify(state.images)) return Promise.resolve({ count: 0 })
        state.images = data.images
        return Promise.resolve({ count: 1 })
      },
    )
    return { state, updateMany, db: { property: { findFirst, updateMany } } as unknown as Db }
  }

  beforeEach(() => {
    loadPhoto.mockClear()
    optimizePhoto.mockReset().mockResolvedValue(Buffer.from("jpeg"))
    storePhoto.mockReset().mockResolvedValue(NEW_URL)
    reportError.mockReset().mockResolvedValue()
  })

  afterAll(() => {
    for (const spy of [optimizePhoto, storePhoto, reportError]) spy.mockRestore()
  })

  test("adds the photo at the end, keeping the others and only touching the gallery", async () => {
    const { state, updateMany, db } = galleryDb(["a", "b"])

    expect(await addPropertyPhoto(freeUser, "p1", loadPhoto, {}, db)).toEqual({
      success: true,
      url: NEW_URL,
      photos: 3,
      remaining: FREE_PHOTO_LIMIT - 3,
    })
    expect(state.images).toEqual(["a", "b", NEW_URL])
    expect(updateMany.mock.calls[0][0]).toEqual({
      where: { id: "p1", userId: "u1", images: { equals: ["a", "b"] } },
      data: { images: ["a", "b", NEW_URL] },
    } as never)
    expect(mockInvalidate).toHaveBeenCalledTimes(1)
    expect(mockDel).not.toHaveBeenCalled()
  })

  test("puts it first when it's the cover", async () => {
    const { state, db } = galleryDb(["a", "b"])
    await addPropertyPhoto(freeUser, "p1", loadPhoto, { setAsCover: true }, db)
    expect(state.images).toEqual([NEW_URL, "a", "b"])
  })

  test("doesn't download anything for someone else's property", async () => {
    const { db } = galleryDb(["a"])
    const result = await addPropertyPhoto({ ...freeUser, id: "u2" }, "p1", loadPhoto, {}, db)
    expect(result).toEqual({ success: false, error: "Propiedad no encontrada" })
    expect(loadPhoto).not.toHaveBeenCalled()
    expect(storePhoto).not.toHaveBeenCalled()
  })

  test("enforces each plan's photo limit before downloading", async () => {
    const free = await addPropertyPhoto(freeUser, "p1", loadPhoto, {}, galleryDb(photos(FREE_PHOTO_LIMIT)).db)
    expect(free).toMatchObject({ success: false, code: "plan_limit" })
    expect(loadPhoto).not.toHaveBeenCalled()

    expect((await addPropertyPhoto(proUser, "p1", loadPhoto, {}, galleryDb(photos(FREE_PHOTO_LIMIT)).db)).success).toBe(true)
    expect((await addPropertyPhoto(proUser, "p1", loadPhoto, {}, galleryDb(photos(PRO_PHOTO_LIMIT)).db)).success).toBe(false)
  })

  test("keeps every photo when several are added at once", async () => {
    const { state, db } = galleryDb(["a"])
    storePhoto.mockImplementation(() => Promise.resolve(`https://blob/${storePhoto.mock.calls.length}.jpg`))
    const results = await Promise.all(Array.from({ length: 5 }, () => addPropertyPhoto(freeUser, "p1", loadPhoto, {}, db)))

    expect(results.every((r) => r.success)).toBe(true)
    expect(new Set(state.images).size).toBe(6)
  })

  test("a write that committed before the connection dropped isn't repeated nor undone", async () => {
    const { state, db } = galleryDb(photos(FREE_PHOTO_LIMIT - 1), (state) => {
      state.images = [...photos(FREE_PHOTO_LIMIT - 1), NEW_URL]
    })
    expect(await addPropertyPhoto(freeUser, "p1", loadPhoto, {}, db)).toMatchObject({
      success: true,
      photos: FREE_PHOTO_LIMIT,
      remaining: 0,
    })
    expect(state.images.filter((image) => image === NEW_URL)).toHaveLength(1)
    expect(mockDel).not.toHaveBeenCalled()
  })

  test("deletes the stored file if the gallery filled up meanwhile", async () => {
    const { db } = galleryDb(photos(FREE_PHOTO_LIMIT - 1), (state) => {
      state.images = photos(FREE_PHOTO_LIMIT)
    })
    expect(await addPropertyPhoto(freeUser, "p1", loadPhoto, {}, db)).toMatchObject({ code: "plan_limit" })
    expect(mockDel).toHaveBeenCalledWith(NEW_URL)
    expect(mockInvalidate).not.toHaveBeenCalled()
  })

  test("deletes the stored file if the database fails", async () => {
    const { db } = galleryDb([], () => {
      throw new Error("db down")
    })
    await expect(addPropertyPhoto(freeUser, "p1", loadPhoto, {}, db)).rejects.toThrow("db down")
    expect(mockDel).toHaveBeenCalledWith(NEW_URL)
  })

  test("reports an orphan file it couldn't delete, without hiding the original error", async () => {
    mockDel.mockRejectedValueOnce(new Error("blob down"))
    const { db } = galleryDb([], () => {
      throw new Error("db down")
    })
    await expect(addPropertyPhoto(freeUser, "p1", loadPhoto, {}, db)).rejects.toThrow("db down")
    expect(reportError).toHaveBeenCalledTimes(1)
  })

  test("returns why an image can't be used, and leaves the gallery alone", async () => {
    const { state, db } = galleryDb(["a"])
    optimizePhoto.mockRejectedValueOnce(new propertyPhotos.PhotoError("No pudimos leer esa imagen."))
    expect(await addPropertyPhoto(freeUser, "p1", loadPhoto, {}, db)).toEqual({
      success: false,
      error: "No pudimos leer esa imagen.",
    })
    expect(storePhoto).not.toHaveBeenCalled()
    expect(state.images).toEqual(["a"])
  })

  test("a storage failure changes nothing", async () => {
    const { state, updateMany, db } = galleryDb(["a"])
    storePhoto.mockRejectedValueOnce(new Error("blob down"))
    await expect(addPropertyPhoto(freeUser, "p1", loadPhoto, {}, db)).rejects.toThrow("blob down")
    expect(updateMany).not.toHaveBeenCalled()
    expect(state.images).toEqual(["a"])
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
