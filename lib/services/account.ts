import { prisma } from "@/lib/prisma"
import { aiMessageLimit, hasProAccess, photoLimit, pinnedLimit, propertyLimit } from "@/lib/plans"
import { readMetrics } from "@/lib/property-metrics"
import { PROPERTY_TYPE_LABELS, TRANSACTION_TYPE_LABELS, TRANSACTION_TYPE_PHRASES } from "@/lib/property-types"
import { daysAgo } from "@/lib/dates"
import { formatCOPCompact } from "@/lib/format"
import { getAppUrl } from "@/lib/urls"
import type { Actor, Db } from "./types"

export type PropertySortKey = "visits" | "shares" | "recent"

export interface ListPropertiesOptions {
  published?: boolean
  sort?: PropertySortKey
}

function startOfTodayUTC(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
}

function aiMessagesUsedToday(user: { aiMessagesUsedToday: number; aiMessagesResetAt: Date | null }): number {
  const needsReset = !user.aiMessagesResetAt || user.aiMessagesResetAt < startOfTodayUTC()
  return needsReset ? 0 : user.aiMessagesUsedToday
}

function publicUrl(property: { slug: string; published: boolean }): string | null {
  return property.published ? `${getAppUrl()}/p/${property.slug}` : null
}

export async function getActor(userId: string, db: Db = prisma): Promise<Actor | null> {
  return db.user.findUnique({ where: { id: userId }, select: { id: true, isPremium: true, role: true } })
}

export async function getAccountSummary(userId: string, db: Db = prisma) {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      name: true,
      email: true,
      role: true,
      isPremium: true,
      agentSlug: true,
      profilePublished: true,
      aiMessagesUsedToday: true,
      aiMessagesResetAt: true,
    },
  })
  if (!user) return null

  const [total, active, pinned] = await Promise.all([
    db.property.count({ where: { userId } }),
    db.property.count({ where: { userId, published: true } }),
    db.property.count({ where: { userId, pinnedAt: { not: null } } }),
  ])

  const proAccess = hasProAccess(user)

  return {
    name: user.name,
    email: user.email,
    plan: proAccess ? "pro" : "free",
    publicProfileUrl: user.agentSlug && user.profilePublished ? `${getAppUrl()}/agente/${user.agentSlug}` : null,
    properties: { total, active, hidden: total - active, activeLimit: propertyLimit(proAccess) },
    photosPerPropertyLimit: photoLimit(proAccess),
    pinned: { used: pinned, limit: pinnedLimit() },
    aiMessagesToday: { used: aiMessagesUsedToday(user), limit: aiMessageLimit(user.isPremium) },
  }
}

async function visitCounts(db: Db, userId: string, propertyId?: string) {
  const base = { property: { userId }, ...(propertyId ? { propertyId } : {}) }
  const [totals, weekly] = await Promise.all([
    db.propertyVisit.groupBy({ by: ["propertyId"], _count: { id: true }, where: base }),
    db.propertyVisit.groupBy({
      by: ["propertyId"],
      _count: { id: true },
      where: { ...base, createdAt: { gte: daysAgo(7) } },
    }),
  ])
  return {
    total: new Map(totals.map((r) => [r.propertyId, r._count.id])),
    lastWeek: new Map(weekly.map((r) => [r.propertyId, r._count.id])),
  }
}

const SUMMARY_SELECT = {
  id: true,
  slug: true,
  title: true,
  type: true,
  transactionType: true,
  price: true,
  city: true,
  neighborhood: true,
  published: true,
  pinnedAt: true,
  shares: true,
  metrics: true,
  createdAt: true,
} as const

export async function listAccountProperties(
  userId: string,
  options: ListPropertiesOptions = {},
  db: Db = prisma,
) {
  const [properties, visits] = await Promise.all([
    db.property.findMany({
      where: { userId, ...(options.published === undefined ? {} : { published: options.published }) },
      select: SUMMARY_SELECT,
      orderBy: { createdAt: "desc" },
    }),
    visitCounts(db, userId),
  ])

  const items = properties.map((p) => ({
    id: p.id,
    title: p.title,
    type: PROPERTY_TYPE_LABELS[p.type] ?? p.type,
    transaction: p.transactionType ? (TRANSACTION_TYPE_LABELS[p.transactionType] ?? p.transactionType) : null,
    priceCOP: p.price.toNumber(),
    location: [p.neighborhood, p.city].filter(Boolean).join(", "),
    published: p.published,
    pinned: p.pinnedAt != null,
    visits: visits.total.get(p.id) ?? 0,
    visitsLast7Days: visits.lastWeek.get(p.id) ?? 0,
    shares: p.shares,
    whatsappClicks: readMetrics(p.metrics).whatsapp,
    publicUrl: publicUrl(p),
    createdAt: p.createdAt.toISOString(),
  }))

  const sort = options.sort ?? "recent"
  if (sort === "visits") items.sort((a, b) => b.visits - a.visits)
  if (sort === "shares") items.sort((a, b) => b.shares - a.shares)
  return items
}

// The photo goes through Next's optimizer: originals are up to 1920 px wide, too
// heavy for a row of small cards.
function cardPhotoUrl(image: string | undefined): string | null {
  return image ? `${getAppUrl()}/_next/image?url=${encodeURIComponent(image)}&w=640&q=75` : null
}

function cardDetails(p: {
  type: string
  transactionType: string | null
  neighborhood: string | null
  city: string
  bedrooms: number | null
  area: number | null
}): string {
  const type = PROPERTY_TYPE_LABELS[p.type] ?? p.type
  const transaction = p.transactionType ? TRANSACTION_TYPE_PHRASES[p.transactionType] : null
  return [
    [type, transaction].filter(Boolean).join(" "),
    [p.neighborhood, p.city].filter(Boolean).join(", "),
    p.bedrooms ? `${p.bedrooms} hab.` : null,
    p.area ? `${p.area.toLocaleString("es-CO")} m²` : null,
  ]
    .filter(Boolean)
    .join(" · ")
}

export async function getPropertyCards(userId: string, propertyIds: string[], db: Db = prisma) {
  const properties = await db.property.findMany({
    where: { userId, id: { in: propertyIds } },
    select: {
      id: true,
      slug: true,
      title: true,
      type: true,
      transactionType: true,
      price: true,
      city: true,
      neighborhood: true,
      bedrooms: true,
      area: true,
      images: true,
      published: true,
    },
  })
  const byId = new Map(properties.map((p) => [p.id, p]))

  return [...new Set(propertyIds)].flatMap((id) => {
    const p = byId.get(id)
    if (!p) return []
    return {
      id: p.id,
      title: p.title,
      price: formatCOPCompact(p.price.toNumber()),
      details: cardDetails(p),
      published: p.published,
      photoUrl: cardPhotoUrl(p.images[0]),
      publicUrl: publicUrl(p),
      editUrl: `${getAppUrl()}/dashboard/properties/${p.id}/edit`,
    }
  })
}

export async function getAccountProperty(userId: string, propertyId: string, db: Db = prisma) {
  const property = await db.property.findFirst({
    where: { id: propertyId, userId },
    select: {
      ...SUMMARY_SELECT,
      previousPrice: true,
      state: true,
      area: true,
      landArea: true,
      bedrooms: true,
      bathrooms: true,
      parking: true,
      gatedCommunity: true,
      description: true,
      images: true,
      videoUrl: true,
      updatedAt: true,
    },
  })
  if (!property) return null

  const visits = await visitCounts(db, userId, property.id)
  const metrics = readMetrics(property.metrics)

  return {
    id: property.id,
    title: property.title,
    type: PROPERTY_TYPE_LABELS[property.type] ?? property.type,
    transaction: property.transactionType
      ? (TRANSACTION_TYPE_LABELS[property.transactionType] ?? property.transactionType)
      : null,
    priceCOP: property.price.toNumber(),
    previousPriceCOP: property.previousPrice?.toNumber() ?? null,
    city: property.city,
    state: property.state,
    neighborhood: property.neighborhood,
    areaM2: property.area,
    landAreaM2: property.landArea,
    bedrooms: property.bedrooms,
    bathrooms: property.bathrooms,
    parking: property.parking,
    gatedCommunity: property.gatedCommunity,
    description: property.description,
    photos: property.images.length,
    hasVideo: Boolean(property.videoUrl),
    published: property.published,
    pinned: property.pinnedAt != null,
    publicUrl: publicUrl(property),
    stats: {
      visits: visits.total.get(property.id) ?? 0,
      visitsLast7Days: visits.lastWeek.get(property.id) ?? 0,
      shares: property.shares,
      whatsappClicks: metrics.whatsapp,
      socialClicks: metrics.social,
      contactClicks: metrics.contact,
    },
    createdAt: property.createdAt.toISOString(),
    updatedAt: property.updatedAt.toISOString(),
  }
}
