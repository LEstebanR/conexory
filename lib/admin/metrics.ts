import { monthKey, monthStart, recentMonths, shiftMonth } from "@/lib/colombia-month"
import { PRO_PRICE_COP } from "@/lib/plans"
import { prisma } from "@/lib/prisma"
import { expensesInMonth } from "./expenses"
import { getMonthlyTraffic } from "./posthog"

// Everything here is about agents: our own accounts and the reviewers' demo
// would hide what is really happening with so few users.
export const AGENT = { role: "user" } as const

// Previous months stay open a few days, so a missed cron run or a late charge
// still lands in the month it belongs to.
const CLOSING_DAYS = 3

export type MonthRow = {
  month: string
  signups: number
  created: number
  shared: number
  activeAgents: number | null
  visits: number
  payingAgents: number
  mrrCop: number
  revenueCop: number
  expensesCop: number
  resultCop: number
  landingVisits: number | null
  signupClicks: number | null
}

type SubscriptionRow = { userId: string; status: string; createdAt: Date; endedAt: Date | null }

export function payingAt(subscriptions: SubscriptionRow[], end: Date, isCurrent: boolean): SubscriptionRow[] {
  return subscriptions.filter((sub) =>
    isCurrent
      ? sub.status === "active"
      : sub.status !== "incomplete" && sub.createdAt < end && (sub.endedAt === null || sub.endedAt >= end),
  )
}

type Cohort = { month: string; signups: number; created: number; shared: number }

// A flag in onboarding survives deleting the property; older accounts only
// have the property itself.
function loadCohorts(): Promise<Cohort[]> {
  return prisma.$queryRaw<Cohort[]>`
    SELECT to_char(u."createdAt" - interval '5 hours', 'YYYY-MM') AS month,
      count(*)::int AS signups,
      count(*) FILTER (WHERE (u."onboarding"->>'firstPropertyCreated') = 'true' OR p.total > 0)::int AS created,
      count(*) FILTER (WHERE (u."onboarding"->>'firstPropertyShared') = 'true' OR p.shares > 0)::int AS shared
    FROM "users" u
    LEFT JOIN (SELECT "userId", count(*) AS total, sum("shares") AS shares FROM "properties" GROUP BY "userId") p
      ON p."userId" = u."id"
    WHERE u."role" = 'user'
    GROUP BY 1`
}

function loadVisits(since: Date) {
  return prisma.$queryRaw<{ month: string; visits: number }[]>`
    SELECT to_char(v."createdAt" - interval '5 hours', 'YYYY-MM') AS month, count(*)::int AS visits
    FROM "property_visits" v
    JOIN "properties" p ON p."id" = v."propertyId"
    JOIN "users" u ON u."id" = p."userId"
    WHERE u."role" = 'user' AND v."createdAt" >= ${since}
    GROUP BY 1`
}

// A refund arrives as a second event of the same payment.
function loadRevenue(since: Date) {
  return prisma.$queryRaw<{ month: string; cents: number }[]>`
    SELECT to_char(e."createdAt" - interval '5 hours', 'YYYY-MM') AS month,
      sum(CASE WHEN e."status" = 'approved' THEN e."amountCents" ELSE -e."amountCents" END)::float8 AS cents
    FROM "payment_events" e
    JOIN "users" u ON u."id" = e."userId"
    WHERE u."role" = 'user' AND e."type" = 'payment' AND e."amountCents" IS NOT NULL
      AND e."status" IN ('approved', 'refunded', 'charged_back') AND e."createdAt" >= ${since}
    GROUP BY 1`
}

// Each subscription keeps the price it was created with, so the last charge is
// what that agent really pays.
async function loadPrices(): Promise<Map<string, number>> {
  const charges = await prisma.paymentEvent.findMany({
    where: { type: "payment", status: "approved", amountCents: { not: null }, user: AGENT },
    select: { userId: true, amountCents: true },
    orderBy: { createdAt: "asc" },
  })
  return new Map(charges.map(({ userId, amountCents }) => [userId!, Math.round(amountCents! / 100)]))
}

export async function getMonthlyHistory(count: number, now: Date = new Date()): Promise<MonthRow[]> {
  const months = recentMonths(count, now)
  const current = months[0]
  const since = monthStart(months[months.length - 1])

  const [cohorts, visits, revenue, prices, subscriptions, expenses, snapshots, activeNow, traffic] = await Promise.all([
    loadCohorts(),
    loadVisits(since),
    loadRevenue(since),
    loadPrices(),
    prisma.subscription.findMany({
      where: { user: AGENT },
      select: { userId: true, status: true, createdAt: true, endedAt: true },
    }),
    prisma.expense.findMany({ select: { amountCop: true, recurring: true, startMonth: true, endMonth: true } }),
    prisma.monthlyMetric.findMany({ where: { month: { in: months } } }),
    prisma.user.count({ where: { ...AGENT, lastSeenAt: { gte: monthStart(current) } } }),
    getMonthlyTraffic(),
  ])

  return months.map((month) => {
    const isCurrent = month === current
    const saved = isCurrent ? undefined : snapshots.find((row) => row.month === month)
    const cohort = cohorts.find((row) => row.month === month)
    const web = traffic?.find((row) => row.month === month)
    const paying = payingAt(subscriptions, monthStart(shiftMonth(month, 1)), isCurrent)
    const revenueCop = saved?.revenueCop ?? Math.round((revenue.find((row) => row.month === month)?.cents ?? 0) / 100)
    const expensesCop = expensesInMonth(expenses, month)
    return {
      month,
      signups: saved?.signups ?? cohort?.signups ?? 0,
      created: cohort?.created ?? 0,
      shared: cohort?.shared ?? 0,
      activeAgents: isCurrent ? activeNow : (saved?.activeAgents ?? null),
      visits: saved?.visits ?? visits.find((row) => row.month === month)?.visits ?? 0,
      payingAgents: saved?.payingAgents ?? paying.length,
      mrrCop: saved?.mrrCop ?? paying.reduce((sum, { userId }) => sum + (prices.get(userId) ?? PRO_PRICE_COP), 0),
      revenueCop,
      expensesCop,
      resultCop: revenueCop - expensesCop,
      landingVisits: web?.landingVisits ?? saved?.landingVisits ?? null,
      signupClicks: web?.signupClicks ?? saved?.signupClicks ?? null,
    }
  })
}

export async function saveMonthlyMetrics(now: Date): Promise<void> {
  const [current] = await getMonthlyHistory(1, now)
  await saveSnapshot(current)

  const closing = new Date(now.getTime() - CLOSING_DAYS * 24 * 60 * 60 * 1000)
  if (monthKey(closing) === current.month) return
  // As seen from its own last moment, so nothing from the new month leaks in.
  // Activity is the exception: lastSeenAt may already belong to the new month.
  const [previous] = await getMonthlyHistory(1, new Date(monthStart(current.month).getTime() - 1))
  await saveSnapshot(previous, { keepSavedState: true })
}

async function saveSnapshot(row: MonthRow, { keepSavedState = false } = {}): Promise<void> {
  const settled = { signups: row.signups, visits: row.visits, revenueCop: row.revenueCop }
  const state = { activeAgents: row.activeAgents ?? 0, payingAgents: row.payingAgents, mrrCop: row.mrrCop }
  const web =
    row.landingVisits === null ? {} : { landingVisits: row.landingVisits, signupClicks: row.signupClicks }
  await prisma.monthlyMetric.upsert({
    where: { month: row.month },
    create: { month: row.month, ...settled, ...state, ...web },
    update: { ...settled, ...web, ...(keepSavedState ? {} : state) },
  })
}

export type Funnel = { signups: number; created: number; shared: number; paying: number }

export async function getFunnel(): Promise<Funnel> {
  const [cohorts, paying] = await Promise.all([
    loadCohorts(),
    prisma.subscription.count({ where: { user: AGENT, status: { in: ["active", "canceling"] } } }),
  ])
  const total = (key: "signups" | "created" | "shared") => cohorts.reduce((sum, row) => sum + row[key], 0)
  return { signups: total("signups"), created: total("created"), shared: total("shared"), paying }
}
