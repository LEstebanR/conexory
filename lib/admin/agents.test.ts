import { beforeEach, describe, expect, mock, test } from "bun:test"

const count = mock((...args: [{ where: Record<string, unknown> }]) => Promise.resolve<number>(args.length))
const groupBy = mock((...args: [unknown]) => {
  void args
  return Promise.resolve([{ userId: "u1" }])
})
mock.module("@/lib/prisma", () => ({ prisma: { user: { count }, property: { groupBy } } }))

const { countSegments, getAgentTotals, parseSegment, segmentWhere, SEGMENTS } = await import("./agents")
const now = new Date("2026-12-29T12:00:00Z")

beforeEach(() => {
  count.mockClear()
})

describe("agent segments", () => {
  test("only accepts known segments", () => {
    expect(parseSegment("inactivos")).toBe("inactivos")
    expect(parseSegment("toString")).toBeNull()
    expect(parseSegment(undefined)).toBeNull()
  })

  test("never includes admin or demo accounts", async () => {
    for (const segment of Object.keys(SEGMENTS)) {
      expect(await segmentWhere(parseSegment(segment)!, now)).toMatchObject({ role: "user" })
    }
  })

  test("someone who shared any property isn't in the unshared segment", async () => {
    expect(await segmentWhere("sin-compartir", now)).toMatchObject({
      AND: [{ properties: { some: {} } }, { properties: { none: { shares: { gt: 0 } } } }],
    })
  })

  test("inactive means two weeks without use, not a recent signup", async () => {
    const since = new Date("2026-12-15T12:00:00Z")
    expect(await segmentWhere("inactivos", now)).toMatchObject({
      createdAt: { lt: since },
      OR: [{ lastSeenAt: null }, { lastSeenAt: { lt: since } }],
    })
  })

  test("the free limit segment lists the agents that reached it", async () => {
    expect(await segmentWhere("en-el-limite", now)).toMatchObject({ id: { in: ["u1"] } })
  })

  test("counts every segment", async () => {
    expect(Object.keys(await countSegments(now))).toEqual(Object.keys(SEGMENTS))
    expect(count).toHaveBeenCalledTimes(5)
  })
})

test("agent totals compare the last week with the one before, without our own accounts", async () => {
  const results = [40, 6, 4, 25, 3]
  results.forEach((value) => count.mockImplementationOnce(() => Promise.resolve(value)))

  expect(await getAgentTotals(now)).toEqual({ total: 40, recent: 6, previousRecent: 4, withActiveProperty: 25, pro: 3 })
  const filters = count.mock.calls.map(([{ where }]) => where)
  expect(filters.every(({ role }) => role === "user")).toBe(true)
  const recentSince = new Date("2026-12-22T12:00:00Z")
  expect(filters[1]).toMatchObject({ createdAt: { gte: recentSince } })
  expect(filters[2]).toMatchObject({ createdAt: { gte: new Date("2026-12-15T12:00:00Z"), lt: recentSince } })
})
