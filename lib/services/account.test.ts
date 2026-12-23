import { beforeEach, describe, expect, mock, setSystemTime, afterEach, test } from "bun:test"
import * as account from "./account"
import type { Db } from "./types"

type Where = Record<string, unknown>

const decimal = (n: number) => ({ toNumber: () => n })

const userFindUnique = mock((...args: [{ where: { id: string } }]) => {
  void args
  return Promise.resolve<Record<string, unknown> | null>(null)
})
const propertyCount = mock((...args: [{ where: Where }]) => {
  void args
  return Promise.resolve(0)
})
const propertyFindMany = mock((...args: [{ where: Where }]) => {
  void args
  return Promise.resolve<Record<string, unknown>[]>([])
})
const propertyFindFirst = mock((...args: [{ where: Where }]) => {
  void args
  return Promise.resolve<Record<string, unknown> | null>(null)
})
const visitGroupBy = mock((...args: [{ where: Where }]) => {
  void args
  return Promise.resolve<{ propertyId: string; _count: { id: number } }[]>([])
})

const db = {
  user: { findUnique: userFindUnique },
  property: { count: propertyCount, findMany: propertyFindMany, findFirst: propertyFindFirst },
  propertyVisit: { groupBy: visitGroupBy },
} as unknown as Db

const getAccountSummary = (userId: string) => account.getAccountSummary(userId, db)
const listAccountProperties = (userId: string, options?: account.ListPropertiesOptions) =>
  account.listAccountProperties(userId, options, db)
const getAccountProperty = (userId: string, propertyId: string) => account.getAccountProperty(userId, propertyId, db)

const baseUser = {
  name: "Ana Gómez",
  email: "ana@example.com",
  role: "user",
  isPremium: false,
  agentSlug: null,
  profilePublished: false,
  aiMessagesUsedToday: 0,
  aiMessagesResetAt: null,
}

function row(overrides: Record<string, unknown>) {
  return {
    id: "p1",
    slug: "apto-poblado",
    title: "Apartamento en El Poblado",
    type: "apartment",
    transactionType: "sale",
    price: decimal(450_000_000),
    city: "Medellín",
    neighborhood: "El Poblado",
    published: true,
    pinnedAt: null,
    shares: 0,
    metrics: {},
    createdAt: new Date("2026-11-01T00:00:00Z"),
    ...overrides,
  }
}

function visits(total: Record<string, number>, lastWeek: Record<string, number> = {}) {
  const toRows = (m: Record<string, number>) => Object.entries(m).map(([propertyId, id]) => ({ propertyId, _count: { id } }))
  visitGroupBy.mockImplementation((args) =>
    Promise.resolve(toRows("createdAt" in args.where ? lastWeek : total)),
  )
}

beforeEach(() => {
  userFindUnique.mockReset()
  propertyCount.mockReset()
  propertyFindMany.mockReset()
  propertyFindFirst.mockReset()
  visitGroupBy.mockReset()
  propertyCount.mockImplementation(() => Promise.resolve(0))
  propertyFindMany.mockImplementation(() => Promise.resolve([]))
  propertyFindFirst.mockImplementation(() => Promise.resolve(null))
  userFindUnique.mockImplementation(() => Promise.resolve(null))
  visits({})
  process.env.APP_URL = "https://conexory.com"
})

afterEach(() => {
  setSystemTime()
  delete process.env.APP_URL
})

describe("getAccountSummary", () => {
  test("returns null when the user does not exist", async () => {
    expect(await getAccountSummary("missing")).toBeNull()
  })

  test("reports free-plan limits and usage from lib/plans", async () => {
    userFindUnique.mockImplementation(() => Promise.resolve(baseUser))
    propertyCount.mockImplementation((args) => {
      if ("published" in args.where) return Promise.resolve(2)
      if ("pinnedAt" in args.where) return Promise.resolve(1)
      return Promise.resolve(3)
    })

    const account = await getAccountSummary("u1")

    expect(account).toMatchObject({
      plan: "free",
      publicProfileUrl: null,
      properties: { total: 3, active: 2, hidden: 1, activeLimit: 3 },
      photosPerPropertyLimit: 10,
      pinned: { used: 1, limit: 3 },
      aiMessagesToday: { used: 0, limit: 0 },
    })
    expect(account).not.toHaveProperty("email")
    for (const [args] of propertyCount.mock.calls) expect(args.where.userId).toBe("u1")
  })

  test("gives admins Pro limits but keeps the AI quota on the billing flag", async () => {
    userFindUnique.mockImplementation(() => Promise.resolve({ ...baseUser, role: "admin" }))

    const account = await getAccountSummary("u1")

    expect(account?.plan).toBe("pro")
    expect(account?.properties.activeLimit).toBe(50)
    expect(account?.photosPerPropertyLimit).toBe(20)
    expect(account?.aiMessagesToday.limit).toBe(0)
  })

  test("counts today's AI messages and resets them on a new UTC day", async () => {
    setSystemTime(new Date("2026-11-26T15:00:00Z"))
    const premium = { ...baseUser, isPremium: true, aiMessagesUsedToday: 4 }

    userFindUnique.mockImplementation(() => Promise.resolve({ ...premium, aiMessagesResetAt: new Date("2026-11-26T00:00:00Z") }))
    expect((await getAccountSummary("u1"))?.aiMessagesToday).toEqual({ used: 4, limit: 10 })

    userFindUnique.mockImplementation(() => Promise.resolve({ ...premium, aiMessagesResetAt: new Date("2026-11-25T00:00:00Z") }))
    expect((await getAccountSummary("u1"))?.aiMessagesToday).toEqual({ used: 0, limit: 10 })
  })

  test("links the public profile only when it is published", async () => {
    userFindUnique.mockImplementation(() => Promise.resolve({ ...baseUser, agentSlug: "ana-gomez", profilePublished: true }))
    expect((await getAccountSummary("u1"))?.publicProfileUrl).toBe("https://conexory.com/agente/ana-gomez")
  })
})

describe("listAccountProperties", () => {
  test("scopes every query to the user and maps dashboard stats", async () => {
    propertyFindMany.mockImplementation(() =>
      Promise.resolve([row({ shares: 5, metrics: { whatsapp: 7 }, pinnedAt: new Date() })]),
    )
    visits({ p1: 12 }, { p1: 3 })

    const [item] = await listAccountProperties("u1")

    expect(propertyFindMany.mock.calls[0][0].where).toEqual({ userId: "u1" })
    for (const [args] of visitGroupBy.mock.calls) expect(args.where.property).toEqual({ userId: "u1" })
    expect(item).toMatchObject({
      id: "p1",
      type: "Apartamento",
      transaction: "Venta",
      priceCOP: 450_000_000,
      location: "El Poblado, Medellín",
      pinned: true,
      visits: 12,
      visitsLast7Days: 3,
      shares: 5,
      whatsappClicks: 7,
      publicUrl: "https://conexory.com/p/apto-poblado",
    })
  })

  test("gives hidden properties no public link, since /p/[slug] 404s for them", async () => {
    propertyFindMany.mockImplementation(() => Promise.resolve([row({ published: false })]))
    propertyFindFirst.mockImplementation(() => Promise.resolve(row({ published: false, images: [], updatedAt: new Date() })))

    expect((await listAccountProperties("u1"))[0].publicUrl).toBeNull()
    expect((await getAccountProperty("u1", "p1"))?.publicUrl).toBeNull()
  })

  test("filters by published when asked", async () => {
    await listAccountProperties("u1", { published: false })
    expect(propertyFindMany.mock.calls[0][0].where).toEqual({ userId: "u1", published: false })
  })

  test("sorts by visits or shares, defaulting to most recent", async () => {
    propertyFindMany.mockImplementation(() =>
      Promise.resolve([row({ id: "a", shares: 1 }), row({ id: "b", shares: 9 }), row({ id: "c", shares: 4 })]),
    )
    visits({ a: 10, b: 2, c: 30 })

    expect((await listAccountProperties("u1")).map((p) => p.id)).toEqual(["a", "b", "c"])
    expect((await listAccountProperties("u1", { sort: "visits" })).map((p) => p.id)).toEqual(["c", "a", "b"])
    expect((await listAccountProperties("u1", { sort: "shares" })).map((p) => p.id)).toEqual(["b", "c", "a"])
  })
})

describe("getAccountProperty", () => {
  test("only looks up the property among the user's own", async () => {
    expect(await getAccountProperty("u1", "someone-elses")).toBeNull()
    expect(propertyFindFirst.mock.calls[0][0].where).toEqual({ id: "someone-elses", userId: "u1" })
    expect(visitGroupBy).not.toHaveBeenCalled()
  })

  test("returns details with the full metrics breakdown", async () => {
    propertyFindFirst.mockImplementation(() =>
      Promise.resolve(
        row({
          previousPrice: decimal(500_000_000),
          state: "Antioquia",
          area: 80,
          landArea: null,
          bedrooms: 3,
          bathrooms: 2,
          parking: 1,
          gatedCommunity: true,
          description: "Vista a la ciudad",
          images: ["a.jpg", "b.jpg"],
          videoUrl: null,
          transactionType: null,
          metrics: { whatsapp: 2, social: { instagram: 4 }, contact: { phone: 1 } },
          updatedAt: new Date("2026-11-20T00:00:00Z"),
        }),
      ),
    )
    visits({ p1: 8 }, { p1: 1 })

    const property = await getAccountProperty("u1", "p1")

    for (const [args] of visitGroupBy.mock.calls) expect(args.where).toMatchObject({ property: { userId: "u1" }, propertyId: "p1" })
    expect(property).toMatchObject({
      transaction: null,
      priceCOP: 450_000_000,
      previousPriceCOP: 500_000_000,
      photos: 2,
      hasVideo: false,
      publicUrl: "https://conexory.com/p/apto-poblado",
      stats: {
        visits: 8,
        visitsLast7Days: 1,
        whatsappClicks: 2,
        socialClicks: { instagram: 4, facebook: 0 },
        contactClicks: { phone: 1, email: 0 },
      },
    })
  })
})

describe("getActor", () => {
  test("loads the plan fields the services gate on", async () => {
    userFindUnique.mockImplementationOnce(() => Promise.resolve({ id: "u1", isPremium: true, role: "user" }))

    expect(await account.getActor("u1", db)).toEqual({ id: "u1", isPremium: true, role: "user" })
    expect(userFindUnique.mock.calls.at(-1)?.[0].where).toEqual({ id: "u1" })
  })
})

describe("getPropertyCards", () => {
  const photo = "https://blob.example.com/a b.jpg"
  const card = (overrides: Record<string, unknown>) =>
    row({ neighborhood: "El Poblado", bedrooms: 3, area: 85.5, images: [photo, "other"], published: true, ...overrides })

  test("returns only the user's properties, in the order asked and without repeats", async () => {
    propertyFindMany.mockImplementationOnce(() => Promise.resolve([card({ id: "p1" }), card({ id: "p2" })]))

    const cards = await account.getPropertyCards("u1", ["p2", "someone-elses", "p1", "p2"], db)

    expect(propertyFindMany.mock.calls.at(-1)?.[0].where).toEqual({
      userId: "u1",
      id: { in: ["p2", "someone-elses", "p1", "p2"] },
    })
    expect(cards.map((c) => c.id)).toEqual(["p2", "p1"])
  })

  test("prepares what the card shows, with the cover photo resized", async () => {
    propertyFindMany.mockImplementationOnce(() => Promise.resolve([card({})]))
    const [result] = await account.getPropertyCards("u1", ["p1"], db)

    expect(result.price.replace(/\s/g, " ")).toBe("$ 450.000.000")
    expect(result).toMatchObject({
      details: "Apartamento en venta · El Poblado, Medellín · 3 hab. · 85,5 m²",
      photoUrl: `https://conexory.com/_next/image?url=${encodeURIComponent(photo)}&w=640&q=75`,
      publicUrl: "https://conexory.com/p/apto-poblado",
      editUrl: "https://conexory.com/dashboard/properties/p1/edit",
    })
  })

  test("a hidden property has no public link, and missing data is left out", async () => {
    propertyFindMany.mockImplementationOnce(() =>
      Promise.resolve([
        card({ published: false, images: [], transactionType: null, neighborhood: null, bedrooms: null, area: null }),
      ]),
    )
    const [result] = await account.getPropertyCards("u1", ["p1"], db)
    expect(result).toMatchObject({ publicUrl: null, photoUrl: null, published: false, details: "Apartamento · Medellín" })
  })
})
