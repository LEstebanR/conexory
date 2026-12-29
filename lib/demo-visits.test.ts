import { beforeEach, describe, expect, mock, test } from "bun:test"

type Row = { propertyId: string; createdAt: Date }

const mockFindMany = mock((...args: [{ where: unknown }]) => {
  void args
  return Promise.resolve<{ id: string; slug: string }[]>([])
})
const mockDeleteMany = mock((...args: [unknown]) => {
  void args
  return Promise.resolve({ count: 0 })
})
const mockCreateMany = mock(({ data }: { data: Row[] }) => Promise.resolve({ count: data.length }))
const mockTransaction = mock((operations: Promise<unknown>[]) => Promise.all(operations))
mock.module("@/lib/prisma", () => ({
  prisma: {
    property: { findMany: mockFindMany },
    propertyVisit: { deleteMany: mockDeleteMany, createMany: mockCreateMany },
    $transaction: mockTransaction,
  },
}))

const { demoVisitRows, refreshDemoVisits } = await import("./demo-visits")

const DAY = 24 * 60 * 60 * 1000
const now = new Date("2027-01-10T14:00:00Z")
const chapinero = { id: "p1", slug: "demo-apartamento-chapinero" }
const envigado = { id: "p2", slug: "demo-casa-envigado" }

beforeEach(() => {
  mockFindMany.mockImplementation(() => Promise.resolve([chapinero, envigado]))
  for (const fn of [mockFindMany, mockDeleteMany, mockCreateMany, mockTransaction]) fn.mockClear()
})

describe("demoVisitRows", () => {
  test("keeps Chapinero as the most visited listing of the last week", () => {
    const rows = demoVisitRows([chapinero, envigado], now)
    const lastWeek = (id: string) =>
      rows.filter((r) => r.propertyId === id && now.getTime() - r.createdAt.getTime() < 7 * DAY).length
    expect(rows).toHaveLength(35)
    expect(lastWeek("p1")).toBe(14)
    expect(lastWeek("p2")).toBe(7)
    expect(rows.every((r) => r.createdAt <= now)).toBe(true)
  })

  test("skips the listings a reviewer deleted", () => {
    expect(demoVisitRows([envigado], now).every((r) => r.propertyId === "p2")).toBe(true)
  })
})

describe("refreshDemoVisits", () => {
  test("replaces only the visits of the demo account's sample listings", async () => {
    expect(await refreshDemoVisits(now)).toBe(35)
    expect(mockFindMany.mock.calls[0][0].where).toMatchObject({
      slug: { in: expect.arrayContaining([chapinero.slug, envigado.slug]) },
      user: { role: "demo" },
    })
    expect(mockDeleteMany).toHaveBeenCalledWith({ where: { propertyId: { in: ["p1", "p2"] } } })
    expect(mockTransaction).toHaveBeenCalledTimes(1)
  })

  test("does nothing when there is no demo account", async () => {
    mockFindMany.mockImplementation(() => Promise.resolve([]))
    expect(await refreshDemoVisits(now)).toBe(0)
    expect(mockTransaction).not.toHaveBeenCalled()
  })
})
