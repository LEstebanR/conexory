import { DEMO_PROPERTIES, DEMO_ROLE } from "@/lib/demo-account"
import { prisma } from "@/lib/prisma"

const DAY_MS = 24 * 60 * 60 * 1000
const SPREAD_DAYS = 14

export function demoVisitRows(properties: { id: string; slug: string }[], now: Date) {
  const idBySlug = new Map(properties.map(({ id, slug }) => [slug, id]))
  return DEMO_PROPERTIES.flatMap(({ slug, visits }) => {
    const propertyId = idBySlug.get(slug)
    if (!propertyId) return []
    return Array.from({ length: visits }, (_, i) => ({
      propertyId,
      createdAt: new Date(now.getTime() - (i % SPREAD_DAYS) * DAY_MS),
    }))
  })
}

// Directory reviewers ask which listing had more visits this week, so the
// sample visits must stay recent for as long as a review takes.
export async function refreshDemoVisits(now: Date): Promise<number> {
  const properties = await prisma.property.findMany({
    where: { slug: { in: DEMO_PROPERTIES.map(({ slug }) => slug) }, user: { role: DEMO_ROLE } },
    select: { id: true, slug: true },
  })
  if (properties.length === 0) return 0

  const [, { count }] = await prisma.$transaction([
    prisma.propertyVisit.deleteMany({ where: { propertyId: { in: properties.map(({ id }) => id) } } }),
    prisma.propertyVisit.createMany({ data: demoVisitRows(properties, now) }),
  ])
  return count
}
