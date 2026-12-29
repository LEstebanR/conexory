import type { Metadata } from "next"
import Link from "next/link"
import { Users, Building2, Zap, TrendingUp, Layers, ListChecks, Eye, Inbox, Phone } from "lucide-react"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { requireAdmin } from "@/lib/require-admin"
import { DEMO_ROLE, LISTED_PROPERTY, REAL_USER } from "@/lib/demo-account"
import { daysAgo } from "@/lib/dates"
import { startOfColombiaMonth, colombiaMonthName } from "@/lib/colombia-month"
import { FREE_PROPERTY_LIMIT } from "@/lib/plans"
import { PROPERTY_TYPE_LABELS } from "@/lib/property-types"
import { cn } from "@/lib/utils"
import AdminNav from "./admin-nav"

const HAS_PHONE = { AND: [{ phone: { not: null } }, { phone: { not: "" } }] } satisfies Prisma.UserWhereInput

export const metadata: Metadata = {
  title: "Admin",
}

function HeroStat({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ElementType
  label: string
  value: number
}) {
  return (
    <div className="min-w-0 px-4 py-6 sm:px-7 sm:py-7">
      <span className="inline-flex w-8 h-8 rounded-lg bg-white/10 items-center justify-center mb-4">
        <Icon className="w-4 h-4 text-white" strokeWidth={2} />
      </span>
      <p className="text-3xl sm:text-5xl font-bold text-white leading-none tabular-nums">
        {value}
      </p>
      <p className="text-xs sm:text-sm text-body font-medium mt-2">{label}</p>
    </div>
  )
}

function MiniStat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="bg-white rounded-2xl border border-hairline p-6 h-full flex flex-col items-center justify-center text-center">
      <p className="text-5xl sm:text-6xl font-bold text-ink tabular-nums leading-none">
        {value}
      </p>
      <p className="text-xs font-semibold text-body uppercase tracking-wider mt-3">{label}</p>
      {hint && <p className="text-xs text-body mt-1">{hint}</p>}
    </div>
  )
}

function DistributionRow({
  label,
  count,
  total,
  emphasize = false,
}: {
  label: string
  count: number
  total: number
  emphasize?: boolean
}) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0
  return (
    <div className="flex items-center gap-3 py-2.5">
      <span className="text-sm font-medium text-body w-32 sm:w-44 truncate flex-shrink-0">{label}</span>
      <div className="flex-1 h-2.5 rounded-full bg-canvas-soft overflow-hidden">
        <div
          className={cn(
            "h-full rounded-full transition-all",
            emphasize ? "bg-ink" : "bg-hairline-strong"
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="text-sm font-bold text-ink tabular-nums w-[4.5rem] text-right flex-shrink-0">
        {count} <span className="text-body font-medium">· {pct}%</span>
      </span>
    </div>
  )
}

function Card({
  title,
  icon: Icon,
  children,
}: {
  title: string
  icon: React.ElementType
  children: React.ReactNode
}) {
  return (
    <div className="bg-white rounded-2xl border border-hairline p-5 sm:p-6 h-full">
      <div className="flex items-center gap-2 mb-4">
        <span className="inline-flex w-7 h-7 rounded-lg bg-canvas-soft items-center justify-center flex-shrink-0">
          <Icon className="w-3.5 h-3.5 text-ink" strokeWidth={2} />
        </span>
        <h3 className="text-sm font-bold text-ink">{title}</h3>
      </div>
      {children}
    </div>
  )
}

export default async function AdminPage() {
  await requireAdmin()
  const week = daysAgo(7)
  const month = daysAgo(30)
  const calendarMonthStart = startOfColombiaMonth()

  const [
    totalUsers,
    newUsers7d,
    newUsers30d,
    freeUsers,
    proUsers,
    usersWithPublishedProperty,
    totalProperties,
    publishedProperties,
    propertiesByType,
    topVisitedPropertyVisits,
    usersWithPhone,
    newUsersWithPhone30d,
    usersWithWhatsapp,
    newUsersWithWhatsapp30d,
  ] = await Promise.all([
    prisma.user.count({ where: REAL_USER }),
    prisma.user.count({ where: { ...REAL_USER, createdAt: { gte: week } } }),
    prisma.user.count({ where: { ...REAL_USER, createdAt: { gte: month } } }),
    // Admins get functional Pro access (hasProAccess), so they're counted as
    // Pro everywhere here even if isPremium is false on their billing record.
    prisma.user.count({ where: { isPremium: false, role: { notIn: ["admin", DEMO_ROLE] } } }),
    prisma.user.count({ where: { ...REAL_USER, OR: [{ isPremium: true }, { role: "admin" }] } }),
    prisma.user.count({ where: { ...REAL_USER, properties: { some: { published: true } } } }),
    prisma.property.count({ where: { user: REAL_USER } }),
    prisma.property.count({ where: LISTED_PROPERTY }),
    prisma.property.groupBy({ by: ["type"], where: { user: REAL_USER }, _count: { id: true } }),
    prisma.propertyVisit.groupBy({
      by: ["propertyId"],
      where: { createdAt: { gte: calendarMonthStart }, property: { user: REAL_USER } },
      _count: { propertyId: true },
      orderBy: { _count: { propertyId: "desc" } },
      take: 10,
    }),
    prisma.user.count({ where: { ...REAL_USER, ...HAS_PHONE } }),
    prisma.user.count({ where: { ...REAL_USER, ...HAS_PHONE, createdAt: { gte: month } } }),
    prisma.user.count({ where: { ...REAL_USER, ...HAS_PHONE, phoneIsWhatsapp: true } }),
    prisma.user.count({ where: { ...REAL_USER, ...HAS_PHONE, phoneIsWhatsapp: true, createdAt: { gte: month } } }),
  ])

  const topVisitedPropertyIds = topVisitedPropertyVisits.map((v) => v.propertyId)
  const topVisitedPropertiesData = await prisma.property.findMany({
    where: { id: { in: topVisitedPropertyIds } },
    select: { id: true, slug: true, title: true, city: true },
  })
  const topVisitedProperties = topVisitedPropertyVisits.flatMap((v) => {
    const property = topVisitedPropertiesData.find((p) => p.id === v.propertyId)
    return property ? [{ ...property, visits: v._count.propertyId }] : []
  })

  // Only users at the limit come back from the DB, so this stays bounded as the
  // free user base grows.
  const freeUsersAtLimitGroups = await prisma.property.groupBy({
    by: ["userId"],
    where: { published: true, user: { isPremium: false, role: { notIn: ["admin", DEMO_ROLE] } } },
    having: { userId: { _count: { equals: FREE_PROPERTY_LIMIT } } },
  })
  const freeUsersAtLimit = freeUsersAtLimitGroups.length

  const unpublishedProperties = totalProperties - publishedProperties
  const sortedPropertyTypes = [...propertiesByType].sort((a, b) => b._count.id - a._count.id)

  return (
    <div className="flex-1 p-6 lg:p-10 max-w-5xl w-full mx-auto">
      <div className="mb-8">
        <p className="text-sm font-medium text-body mb-1">Admin</p>
        <h1 className="text-3xl sm:text-4xl font-bold text-ink">Métricas</h1>
      </div>

      <AdminNav />

      {/* Headline numbers */}
      <div className="rounded-2xl bg-elevated grid grid-cols-2 sm:grid-cols-4 divide-x divide-y sm:divide-y-0 divide-white/10 mb-8">
        <HeroStat icon={Users} label="Usuarios totales" value={totalUsers} />
        <HeroStat icon={Building2} label="Propiedades totales" value={totalProperties} />
        <HeroStat icon={Zap} label="Usuarios Pro" value={proUsers} />
        <HeroStat icon={TrendingUp} label="Nuevos (30 días)" value={newUsers30d} />
      </div>

      {/* Usuarios */}
      <div className="mb-8">
        <h2 className="text-sm font-bold text-ink uppercase tracking-wider mb-3">Usuarios</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <Card title="Free vs Pro" icon={Users}>
            <DistributionRow label="Free" count={freeUsers} total={totalUsers} />
            <DistributionRow label="Pro" count={proUsers} total={totalUsers} emphasize />
          </Card>
          <div className="grid grid-cols-2 gap-4 h-full">
            <MiniStat label="Nuevos (7 días)" value={newUsers7d} />
            <MiniStat label="Con propiedad publicada" value={usersWithPublishedProperty} />
          </div>
          <Card title="Teléfono y WhatsApp" icon={Phone}>
            <DistributionRow label="Con teléfono" count={usersWithPhone} total={totalUsers} />
            <DistributionRow label="Con WhatsApp" count={usersWithWhatsapp} total={totalUsers} emphasize />
            <DistributionRow label="Nuevos con teléfono" count={newUsersWithPhone30d} total={newUsers30d} />
            <DistributionRow label="Nuevos con WhatsApp" count={newUsersWithWhatsapp30d} total={newUsers30d} emphasize />
            <p className="text-xs text-body mt-2">Nuevos: registrados en los últimos 30 días.</p>
          </Card>
        </div>
      </div>

      {/* Propiedades */}
      <div className="mb-8">
        <h2 className="text-sm font-bold text-ink uppercase tracking-wider mb-3">Propiedades</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <Card title="Publicadas vs despublicadas" icon={ListChecks}>
            <DistributionRow label="Publicadas" count={publishedProperties} total={totalProperties} emphasize />
            <DistributionRow label="Despublicadas" count={unpublishedProperties} total={totalProperties} />
          </Card>
          <Card title="Distribución por tipo" icon={Layers}>
            {sortedPropertyTypes.length === 0 ? (
              <p className="text-sm text-body">Sin datos todavía.</p>
            ) : (
              sortedPropertyTypes.map((row) => (
                <DistributionRow
                  key={row.type}
                  label={PROPERTY_TYPE_LABELS[row.type] ?? row.type}
                  count={row._count.id}
                  total={totalProperties}
                />
              ))
            )}
          </Card>
        </div>
      </div>

      {/* Planes */}
      <div className="mb-8">
        <h2 className="text-sm font-bold text-ink uppercase tracking-wider mb-3">Planes</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          <MiniStat label="Free" value={freeUsers} />
          <MiniStat
            label="Free en el límite"
            value={freeUsersAtLimit}
            hint={`${FREE_PROPERTY_LIMIT}/${FREE_PROPERTY_LIMIT} propiedades activas`}
          />
          <MiniStat label="Pro activos" value={proUsers} />
        </div>
      </div>

      {/* Top propiedades */}
      <div className="mb-8">
        <h2 className="text-sm font-bold text-ink uppercase tracking-wider mb-3">
          Top 10 propiedades por visitas de {colombiaMonthName()}
        </h2>
        <div className="bg-white rounded-2xl border border-hairline divide-y divide-hairline">
          {topVisitedProperties.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-14 px-5 text-center">
              <span className="inline-flex w-12 h-12 rounded-2xl bg-canvas-soft items-center justify-center">
                <Inbox className="w-5 h-5 text-mute" strokeWidth={1.75} />
              </span>
              <div>
                <p className="text-sm font-semibold text-ink">Sin visitas este mes</p>
                <p className="text-xs text-body mt-0.5">Cuando las propiedades reciban visitas en el mes, el top aparecerá aquí.</p>
              </div>
            </div>
          ) : (
            topVisitedProperties.map((p, i) => (
              <Link
                key={p.id}
                href={`/p/${p.slug}`}
                target="_blank"
                className="flex items-center gap-4 px-5 py-3 hover:bg-canvas-softer transition-colors"
              >
                <span
                  className={
                    i === 0
                      ? "flex-shrink-0 w-6 h-6 rounded-full bg-ink text-white text-xs font-bold flex items-center justify-center"
                      : "flex-shrink-0 w-6 h-6 rounded-full bg-canvas-soft text-ink text-xs font-bold flex items-center justify-center"
                  }
                >
                  {i + 1}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-ink truncate">{p.title}</p>
                  <p className="text-xs text-body truncate">{p.city}</p>
                </div>
                <span className="flex items-center gap-1.5 text-sm font-bold text-ink tabular-nums flex-shrink-0">
                  <Eye className="w-3.5 h-3.5 text-mute" strokeWidth={1.75} />
                  {p.visits}
                </span>
              </Link>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
