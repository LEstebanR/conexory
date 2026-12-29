import { mockRevalidateTag } from "@/test-setup"
import { afterAll, describe, test, expect, mock, spyOn } from "bun:test"
import * as onboardingServer from "@/lib/onboarding-server"
import * as analytics from "@/lib/analytics"
import * as lifecycle from "@/lib/lifecycle"

const mockGetSession = mock(() =>
  Promise.resolve<{ user: { id: string; isPremium: boolean; role: string } } | null>({
    user: { id: "u1", isPremium: false, role: "user" },
  })
)

mock.module("@/lib/auth", () => ({
  getSession: mockGetSession,
  auth: { api: {} },
}))

// next/headers is mocked globally in test-setup.ts

const mockPropertyCount = mock(() => Promise.resolve(0))
const mockPropertyFindUnique = mock(() => Promise.resolve(null))
const mockPropertyCreate = mock((...args: [{ data: { userId: string } }]) => {
  void args
  return Promise.resolve({ id: "prop-1" })
})
const mockUserFindUnique = mock(() => Promise.resolve<{ bioEn: string | null } | null>(null))
const mockUserUpdateMany = mock((...args: unknown[]) => {
  void args
  return Promise.resolve({ count: 1 })
})

mock.module("@/lib/prisma", () => ({
  prisma: {
    property: {
      count: mockPropertyCount,
      findUnique: mockPropertyFindUnique,
      create: mockPropertyCreate,
    },
    user: { findUnique: mockUserFindUnique, updateMany: mockUserUpdateMany },
  },
}))

const mockConsoleError = spyOn(console, "error").mockImplementation(() => {})

const mockSetOnboardingFlag = mock(() => Promise.resolve(true))
// spyOn instead of mock.module: a module mock is process-wide and would leak
// into lib/onboarding-server.test.ts when it runs later.
const mockSetOnboardingFlagSpy = spyOn(onboardingServer, "setOnboardingFlag").mockImplementation(mockSetOnboardingFlag)
afterAll(() => mockSetOnboardingFlagSpy.mockRestore())

// spyOn instead of mock.module: a module mock is process-wide and would hand
// this fake to lib/analytics.test.ts if it runs later.
const mockTrackEvent = spyOn(analytics, "trackEvent").mockImplementation(() => Promise.resolve())
afterAll(() => mockTrackEvent.mockRestore())
const mockNotifyLimit = spyOn(lifecycle, "notifyIfReachedFreeLimit").mockImplementation(() => Promise.resolve())
afterAll(() => mockNotifyLimit.mockRestore())

const { createProperty, getEnglishProfileStatus } = await import("./actions")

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

describe("createProperty", () => {
  test("returns error when unauthenticated", async () => {
    mockGetSession.mockImplementation(() => Promise.resolve(null))
    const result = await createProperty(validInput)
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error).toMatch(/sesión/i)
    mockGetSession.mockImplementation(() =>
      Promise.resolve({ user: { id: "u1", isPremium: false, role: "user" } })
    )
  })

  test("returns error for invalid input", async () => {
    const result = await createProperty({ ...validInput, title: "" })
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error).toBeDefined()
  })

  test("returns error when photo limit exceeded (free user)", async () => {
    const images = Array.from({ length: 11 }, (_, i) => `https://example.com/${i}.jpg`)
    const result = await createProperty({ ...validInput, images })
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error).toMatch(/foto/i)
  })

  test("returns error when active property limit reached (free user)", async () => {
    mockPropertyCount.mockImplementation(() => Promise.resolve(3))
    const result = await createProperty(validInput)
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error).toMatch(/límite|máximo/i)
    mockPropertyCount.mockImplementation(() => Promise.resolve(0))
  })

  test("creates property and returns id on valid input", async () => {
    const result = await createProperty(validInput)
    expect(result.success).toBe(true)
    if (result.success) expect(result.id).toBe("prop-1")
  })

  test("calls prisma.property.create with correct userId", async () => {
    mockRevalidateTag.mockClear()
    mockPropertyCreate.mockClear()
    await createProperty(validInput)
    expect(mockPropertyCreate).toHaveBeenCalledTimes(1)
    expect(mockRevalidateTag).toHaveBeenCalledWith("public-listings", { expire: 0 })
    const [call] = mockPropertyCreate.mock.calls
    expect(call[0].data.userId).toBe("u1")
  })

  test("calls setOnboardingFlag after successful creation", async () => {
    mockSetOnboardingFlag.mockClear()
    await createProperty(validInput)
    expect(mockSetOnboardingFlag).toHaveBeenCalledWith("u1", "firstPropertyCreated")
  })

  test("tracks first_property_created only when the flag was just set", async () => {
    mockTrackEvent.mockClear()
    mockSetOnboardingFlag.mockImplementationOnce(() => Promise.resolve(true))
    await createProperty(validInput)
    expect(mockTrackEvent).toHaveBeenCalledWith("u1", "first_property_created")

    mockTrackEvent.mockClear()
    mockSetOnboardingFlag.mockImplementationOnce(() => Promise.resolve(false))
    await createProperty(validInput)
    expect(mockTrackEvent).not.toHaveBeenCalled()
  })

  test("does not track nor fail the create when the flag write fails", async () => {
    mockTrackEvent.mockClear()
    mockSetOnboardingFlag.mockImplementationOnce(() => Promise.reject(new Error("db blip")))
    const result = await createProperty(validInput)
    expect(result.success).toBe(true)
    expect(mockTrackEvent).not.toHaveBeenCalled()
  })

  test("hands the post-create active count to the limit notification", async () => {
    mockNotifyLimit.mockClear()
    mockPropertyCount.mockImplementation(() => Promise.resolve(2))
    await createProperty(validInput)
    expect(mockNotifyLimit).toHaveBeenCalledWith("u1", 3, false)
    mockPropertyCount.mockImplementation(() => Promise.resolve(0))
  })

  test("does not notify when the create is rejected at the limit", async () => {
    mockNotifyLimit.mockClear()
    mockPropertyCount.mockImplementation(() => Promise.resolve(3))
    await createProperty(validInput)
    expect(mockNotifyLimit).not.toHaveBeenCalled()
    mockPropertyCount.mockImplementation(() => Promise.resolve(0))
  })

  test("logs the exception and returns error on unexpected failure", async () => {
    mockPropertyCreate.mockImplementation(() => { throw new Error("DB down") })
    mockConsoleError.mockClear()
    const result = await createProperty(validInput)
    expect(result.success).toBe(false)
    expect(mockConsoleError).toHaveBeenCalledTimes(1)
    mockPropertyCreate.mockImplementation(() => Promise.resolve({ id: "prop-1" }))
  })

  test("rejects a mistyped WhatsApp before creating the property", async () => {
    mockPropertyCreate.mockClear()
    mockUserUpdateMany.mockClear()
    const result = await createProperty(validInput, "30012")
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error).toMatch(/WhatsApp/)
    expect(mockPropertyCreate).not.toHaveBeenCalled()
    expect(mockUserUpdateMany).not.toHaveBeenCalled()
  })

  test("saves the WhatsApp only when the agent has no phone yet", async () => {
    mockUserUpdateMany.mockClear()
    const result = await createProperty(validInput, "+57 300 123 4567")
    expect(result.success).toBe(true)
    expect(mockUserUpdateMany).toHaveBeenCalledWith({
      where: { id: "u1", OR: [{ phone: null }, { phone: "" }] },
      data: { phone: "3001234567", phoneIsWhatsapp: true },
    })
  })

  test("does not touch the phone when no WhatsApp is given", async () => {
    mockUserUpdateMany.mockClear()
    await createProperty(validInput)
    expect(mockUserUpdateMany).not.toHaveBeenCalled()
  })

  test("still succeeds when saving the WhatsApp fails", async () => {
    mockConsoleError.mockClear()
    mockUserUpdateMany.mockImplementationOnce(() => Promise.reject(new Error("db blip")))
    const result = await createProperty(validInput, "3001234567")
    expect(result.success).toBe(true)
  })

  test("pro user can exceed free photo limit up to pro limit", async () => {
    mockGetSession.mockImplementation(() =>
      Promise.resolve({ user: { id: "u1", isPremium: true, role: "user" } })
    )
    const images = Array.from({ length: 15 }, (_, i) => `https://example.com/${i}.jpg`)
    const result = await createProperty({ ...validInput, images })
    expect(result.success).toBe(true)
    mockGetSession.mockImplementation(() =>
      Promise.resolve({ user: { id: "u1", isPremium: false, role: "user" } })
    )
  })
})

describe("getEnglishProfileStatus", () => {
  test("returns false when unauthenticated", async () => {
    mockGetSession.mockImplementation(() => Promise.resolve(null))
    expect(await getEnglishProfileStatus()).toBe(false)
    mockGetSession.mockImplementation(() =>
      Promise.resolve({ user: { id: "u1", isPremium: false, role: "user" } })
    )
  })

  test("reflects whether the agent has an English bio", async () => {
    mockUserFindUnique.mockImplementation(() => Promise.resolve({ bioEn: "Real estate agent" }))
    expect(await getEnglishProfileStatus()).toBe(true)
    mockUserFindUnique.mockImplementation(() => Promise.resolve({ bioEn: null }))
    expect(await getEnglishProfileStatus()).toBe(false)
    mockUserFindUnique.mockImplementation(() => Promise.resolve(null))
  })
})
