import { beforeEach, describe, expect, mock, test } from "bun:test"

const count = mock((...args: [{ where: Record<string, unknown> }]) => Promise.resolve(args.length))
const groupBy = mock((...args: [unknown]) => {
  void args
  return Promise.resolve([{ userId: "u1" }])
})
mock.module("@/lib/prisma", () => ({ prisma: { user: { count }, property: { groupBy } } }))

const { countSegments, parseSegment, segmentWhere, SEGMENTS } = await import("./agents")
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
