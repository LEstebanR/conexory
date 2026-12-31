import type { Prisma } from "@prisma/client"
import { FREE_PROPERTY_LIMIT } from "@/lib/plans"
import { prisma } from "@/lib/prisma"
import { AGENT } from "./metrics"

const DAY_MS = 24 * 60 * 60 * 1000
const INACTIVE_AFTER_DAYS = 14
const RECENT_DAYS = 7

export const SEGMENTS = {
  "sin-propiedad": "Sin propiedad",
  "sin-compartir": "Sin compartir",
  "en-el-limite": "En el límite",
  inactivos: "Inactivos",
  pro: "Pro",
} as const

export type Segment = keyof typeof SEGMENTS

export function parseSegment(value: unknown): Segment | null {
  return typeof value === "string" && Object.hasOwn(SEGMENTS, value) ? (value as Segment) : null
}

export async function segmentWhere(segment: Segment, now: Date = new Date()): Promise<Prisma.UserWhereInput> {
  const inactiveSince = new Date(now.getTime() - INACTIVE_AFTER_DAYS * DAY_MS)
  switch (segment) {
    case "sin-propiedad":
      return { ...AGENT, properties: { none: {} } }
    case "sin-compartir":
      return {
        ...AGENT,
        AND: [{ properties: { some: {} } }, { properties: { none: { shares: { gt: 0 } } } }],
      }
    case "en-el-limite":
      return { ...AGENT, id: { in: await agentsAtLimit() } }
    case "inactivos":
      return {
        ...AGENT,
        createdAt: { lt: inactiveSince },
        properties: { some: {} },
        OR: [{ lastSeenAt: null }, { lastSeenAt: { lt: inactiveSince } }],
      }
    case "pro":
      return { ...AGENT, isPremium: true }
  }
}

async function agentsAtLimit(): Promise<string[]> {
  const groups = await prisma.property.groupBy({
    by: ["userId"],
    where: { published: true, user: { ...AGENT, isPremium: false } },
    having: { userId: { _count: { gte: FREE_PROPERTY_LIMIT } } },
  })
  return groups.map(({ userId }) => userId)
}

export async function countSegments(now: Date = new Date()): Promise<Record<Segment, number>> {
  const entries = await Promise.all(
    (Object.keys(SEGMENTS) as Segment[]).map(async (segment) => [
      segment,
      await prisma.user.count({ where: await segmentWhere(segment, now) }),
    ]),
  )
  return Object.fromEntries(entries)
}

export type AgentTotals = {
  total: number
  recent: number
  previousRecent: number
  withActiveProperty: number
  pro: number
}

export async function getAgentTotals(now: Date = new Date()): Promise<AgentTotals> {
  const recentSince = new Date(now.getTime() - RECENT_DAYS * DAY_MS)
  const previousSince = new Date(now.getTime() - 2 * RECENT_DAYS * DAY_MS)
  const count = (where: Prisma.UserWhereInput) => prisma.user.count({ where: { ...AGENT, ...where } })

  const [total, recent, previousRecent, withActiveProperty, pro] = await Promise.all([
    count({}),
    count({ createdAt: { gte: recentSince } }),
    count({ createdAt: { gte: previousSince, lt: recentSince } }),
    count({ properties: { some: { published: true } } }),
    count({ isPremium: true }),
  ])
  return { total, recent, previousRecent, withActiveProperty, pro }
}
