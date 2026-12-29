import { afterAll, beforeEach, describe, expect, mock, spyOn, test } from "bun:test"
import { PRO_PRICE_COP } from "@/lib/plans"
import * as posthog from "./posthog"

type Row = Record<string, unknown>
const data = {
  cohorts: [] as Row[], visits: [] as Row[], revenue: [] as Row[], charges: [] as Row[],
  subscriptions: [] as Row[], expenses: [] as Row[], snapshots: [] as Row[], active: 0,
}

const queryRaw = mock((strings: TemplateStringsArray) => {
  const sql = strings.join("?")
  if (sql.includes("property_visits")) return Promise.resolve(data.visits)
  if (sql.includes("payment_events")) return Promise.resolve(data.revenue)
  return Promise.resolve(data.cohorts)
})
const upsert = mock((...args: [{ where: Row; create: Row; update: Row }]) => {
  void args
  return Promise.resolve({})
})
mock.module("@/lib/prisma", () => ({
  prisma: {
    $queryRaw: queryRaw,
    paymentEvent: { findMany: () => Promise.resolve(data.charges) },
    subscription: { findMany: () => Promise.resolve(data.subscriptions), count: () => Promise.resolve(1) },
    expense: { findMany: () => Promise.resolve(data.expenses) },
    monthlyMetric: { findMany: () => Promise.resolve(data.snapshots), upsert },
    user: { count: () => Promise.resolve(data.active) },
  },
}))
const traffic = spyOn(posthog, "getMonthlyTraffic").mockImplementation(() => Promise.resolve(null))
afterAll(() => traffic.mockRestore())

const { getFunnel, getMonthlyHistory, payingAt, saveMonthlyMetrics } = await import("./metrics")
const now = new Date("2026-12-29T12:00:00Z")
const subscription = { userId: "u1", status: "active", createdAt: new Date("2026-11-10T12:00:00Z"), endedAt: null }

beforeEach(() => {
  Object.assign(data, {
    cohorts: [{ month: "2026-12", signups: 4, created: 2, shared: 1 }, { month: "2026-11", signups: 5, created: 1, shared: 0 }],
    visits: [{ month: "2026-12", visits: 20 }],
    revenue: [{ month: "2026-12", cents: 4_990_000 }],
    charges: [], subscriptions: [subscription], snapshots: [], active: 3,
    expenses: [{ amountCop: 80_000, recurring: true, startMonth: "2026-12", endMonth: null }],
  })
  upsert.mockClear()
  traffic.mockImplementation(() => Promise.resolve(null))
})

describe("getMonthlyHistory", () => {
  test("puts the current month together from live data", async () => {
    const [current] = await getMonthlyHistory(2, now)
    expect(current).toEqual({
      month: "2026-12", signups: 4, created: 2, shared: 1, activeAgents: 3, visits: 20, payingAgents: 1,
      mrrCop: PRO_PRICE_COP, revenueCop: 49_900, expensesCop: 80_000, resultCop: -30_100,
      landingVisits: null, signupClicks: null,
    })
  })

  test("an agent on an older price counts with what they pay", async () => {
    data.charges = [{ userId: "u1", amountCents: 6_999_900 }, { userId: "u1", amountCents: 3_990_000 }]
    expect((await getMonthlyHistory(1, now))[0].mrrCop).toBe(39_900)
  })

  test("a closed month keeps its saved numbers", async () => {
    data.snapshots = [{
      month: "2026-11", signups: 6, activeAgents: 5, visits: 40, payingAgents: 2, mrrCop: 99_800,
      revenueCop: 99_800, landingVisits: 100, signupClicks: 9,
    }]
    const [, previous] = await getMonthlyHistory(2, now)
    expect(previous).toMatchObject({ signups: 6, created: 1, activeAgents: 5, visits: 40, mrrCop: 99_800, landingVisits: 100 })
  })

  test("a month without a snapshot doesn't invent its activity", async () => {
    expect((await getMonthlyHistory(2, now))[1].activeAgents).toBeNull()
  })

  test("adds the web traffic", async () => {
    traffic.mockImplementation(() => Promise.resolve([{ month: "2026-12", landingVisits: 50, signupClicks: 7 }]))
    expect((await getMonthlyHistory(1, now))[0]).toMatchObject({ landingVisits: 50, signupClicks: 7 })
  })
})

test("payingAt leaves out unfinished, later and already ended subscriptions", () => {
  const end = new Date("2026-12-01T05:00:00Z")
  const later = { ...subscription, createdAt: new Date("2026-12-02T12:00:00Z") }
  const ended = { ...subscription, status: "cancelled", endedAt: new Date("2026-11-20T12:00:00Z") }
  const endedLater = { ...ended, endedAt: new Date("2026-12-05T12:00:00Z") }
  const incomplete = { ...subscription, status: "incomplete" }
  expect(payingAt([later, ended, endedLater, incomplete], end, false)).toEqual([endedLater])
  expect(payingAt([subscription, ended], end, true)).toEqual([subscription])
})

describe("saveMonthlyMetrics", () => {
  test("saves the current month", async () => {
    await saveMonthlyMetrics(now)
    expect(upsert).toHaveBeenCalledTimes(1)
    expect(upsert.mock.calls[0][0]).toMatchObject({
      where: { month: "2026-12" },
      update: { signups: 4, activeAgents: 3, revenueCop: 49_900 },
    })
    expect(upsert.mock.calls[0][0].update).not.toHaveProperty("landingVisits")
  })

  test("closes the previous month without touching its activity", async () => {
    traffic.mockImplementation(() => Promise.resolve([{ month: "2026-12", landingVisits: 50, signupClicks: 7 }]))
    await saveMonthlyMetrics(new Date("2027-01-02T14:00:00Z"))
    expect(upsert.mock.calls.map(([{ where }]) => where.month)).toEqual(["2027-01", "2026-12"])
    const { update, create } = upsert.mock.calls[1][0]
    expect(update).toEqual({ signups: 4, visits: 20, revenueCop: 49_900, landingVisits: 50, signupClicks: 7 })
    expect(create).toMatchObject({ activeAgents: 3, payingAgents: 1 })
  })
})

test("getFunnel adds every month up", async () => {
  expect(await getFunnel()).toEqual({ signups: 9, created: 3, shared: 1, paying: 1 })
})
