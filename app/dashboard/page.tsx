import { getSession } from "@/lib/auth"
import { redirectToLogin } from "@/lib/redirect-to-login"
import { prisma } from "@/lib/prisma"
import Link from "next/link"
import { Plus, Building2, Zap, LinkIcon, Eye, Share2, CalendarClock } from "lucide-react"
import { Button } from "@/components/ui/button"
import { propertyLimit, hasProAccess, PRO_PRICE_LABEL, PRO_PROPERTY_LIMIT } from "@/lib/plans"
import PropertiesList, { type PropertyItem } from "./properties-list"
import UpgradeSuccessToast from "./upgrade-success-toast"
import OnboardingStepper from "./onboarding-stepper"
import DashboardOnboarding from "./dashboard-onboarding"
import { isOnboardingComplete, parseOnboarding, type OnboardingProgress } from "@/lib/onboarding"
import { PROPERTY_TYPE_LABELS } from "@/lib/property-types"
import { readMetrics } from "@/lib/property-metrics"
import PortfolioPanel from "./portfolio-panel"
import ReferralPrompt from "./referral-prompt"
import { referralUrl, shouldShowReferralPrompt } from "@/lib/referral"
import { getAppUrl } from "@/lib/urls"
import { daysAgo, formatColombiaDate, colombiaHour } from "@/lib/dates"
import { formatCOPCompact } from "@/lib/format"
import { getTrial, isTrialEndingSoon, type Trial } from "@/lib/subscription"
import { hasWhatsappContact } from "@/lib/phone"

function greeting(name: string): string {
  const hour = colombiaHour()
  const saludo = hour < 12 ? "Buenos días" : hour < 18 ? "Buenas tardes" : "Buenas noches"
  return `${saludo}, ${name.split(" ")[0]}`
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ upgrade?: string; id?: string }>
}) {
  const [session, sp] = await Promise.all([
    getSession(),
    searchParams,
  ])
  if (!session) return redirectToLogin()

  const upgrade = sp.upgrade
  // Card flow lands on ?upgrade=processing; the legacy Web Checkout appended
  // ?id=<transactionId>&env=<env>. Either signal means we're waiting on the webhook.
  const isPostPayment =
    upgrade === "success" || upgrade === "processing" || Boolean(sp.id)

  const agentProfile = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { agentSlug: true, profilePublished: true, onboarding: true, phone: true, phoneIsWhatsapp: true },
  })
  const onboarding = parseOnboarding(agentProfile?.onboarding)

  const weekAgo = daysAgo(7)

  const [properties, visitTotals, visitWeekly] = await Promise.all([
    prisma.property.findMany({
      where: { userId: session.user.id },
      select: {
        id: true,
        slug: true,
        title: true,
        type: true,
        published: true,
        pinnedAt: true,
        shares: true,
        price: true,
        previousPrice: true,
        city: true,
        neighborhood: true,
        area: true,
        bedrooms: true,
        bathrooms: true,
        parking: true,
        images: true,
        createdAt: true,
        metrics: true,
      },
      orderBy: [{ published: "desc" }, { createdAt: "desc" }],
    }),
    prisma.propertyVisit.groupBy({
      by: ["propertyId"],
      _count: { id: true },
      where: { property: { userId: session.user.id } },
    }),
    prisma.propertyVisit.groupBy({
      by: ["propertyId"],
      _count: { id: true },
      where: { property: { userId: session.user.id }, createdAt: { gte: weekAgo } },
    }),
  ])

  type P = (typeof properties)[number]
  const activeCount = properties.filter((p: P) => p.published).length
  const count = properties.length
  const totalShares = properties.reduce((sum: number, p: P) => sum + p.shares, 0)

  // Onboarding "Primeros pasos" progress is persisted on the create/share events
  // (onboarding.firstProperty*), so deleting every property never re-shows it.
  const hasProperty = count > 0
  const onboardingProgress: OnboardingProgress = {
    firstPropertyCreated: onboarding.firstPropertyCreated,
    firstPropertyShared: onboarding.firstPropertyShared,
    hasWhatsapp: !!agentProfile && hasWhatsappContact(agentProfile),
    whatsappDismissed: onboarding.whatsappDismissed,
  }
  const onboardingComplete = isOnboardingComplete(onboardingProgress)
  const showReferralPrompt = shouldShowReferralPrompt({
    firstPropertyShared: onboarding.firstPropertyShared,
    referralPromptDismissed: onboarding.referralPromptDismissed,
    agentSlug: agentProfile?.agentSlug,
  })
  const firstPropertyId = hasProperty
    ? properties.reduce((earliest: P, p: P) => (p.createdAt < earliest.createdAt ? p : earliest)).id
    : null

  let rawIsPremium = session.user.isPremium
  if (isPostPayment) {
    const freshUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { isPremium: true },
    })
    rawIsPremium = freshUser?.isPremium ?? session.user.isPremium
  }
  // Admins get full Pro access without a real subscription — gate features on
  // this, but keep billing facts (below) tied to the raw isPremium flag.
  const isPremium = hasProAccess({ isPremium: rawIsPremium, role: session.user.role })

  let cancelingUntil: Date | null = null
  let trial: Trial | null = null
  if (rawIsPremium) {
    const [sub, userTrial] = await Promise.all([
      prisma.subscription.findUnique({
        where: { userId: session.user.id },
        select: { status: true, currentPeriodEnd: true },
      }),
      getTrial(session.user.id),
    ])
    if (sub?.status === "canceling") cancelingUntil = sub.currentPeriodEnd
    trial = userTrial && isTrialEndingSoon(userTrial) ? userTrial : null
  }

  const limit = propertyLimit(isPremium)
  const atLimit = activeCount >= limit
  const upgradeHref = isPremium ? "/contacto" : "/dashboard/upgrade"
  const upgradeLabel = isPremium ? "Plan a medida" : "Actualizar a Pro"
  const limitTitle = isPremium ? "Límite del plan Pro alcanzado" : "Límite del plan gratuito alcanzado"
  const limitMessage = isPremium
    ? `Tienes ${activeCount} propiedades activas, el máximo de tu plan Pro. Contáctanos para un plan personalizado.`
    : `Tienes ${activeCount} propiedades activas. Actualiza a Pro para publicar hasta ${PRO_PROPERTY_LIMIT} propiedades.`

  const visitTotalMap = new Map(visitTotals.map((r) => [r.propertyId, r._count.id]))
  const visitWeekMap = new Map(visitWeekly.map((r) => [r.propertyId, r._count.id]))

  const items: PropertyItem[] = properties.map((p: P) => ({
    id: p.id,
    slug: p.slug,
    title: p.title,
    type: p.type,
    typeLabel: PROPERTY_TYPE_LABELS[p.type] ?? p.type,
    published: p.published,
    pinned: p.pinnedAt != null,
    shares: p.shares,
    price: formatCOPCompact(p.price.toNumber()),
    priceValue: p.price.toNumber(),
    location: [p.neighborhood, p.city].filter(Boolean).join(", "),
    area: p.area,
    bedrooms: p.bedrooms,
    bathrooms: p.bathrooms,
    parking: p.parking,
    image: p.images[0] ?? null,
    createdAt: p.createdAt.getTime(),
    visits: visitTotalMap.get(p.id) ?? 0,
    visitsThisWeek: visitWeekMap.get(p.id) ?? 0,
    whatsappClicks: readMetrics(p.metrics).whatsapp,
    isPremium,
    priceReduced: p.previousPrice != null && Number(p.previousPrice) > p.price.toNumber(),
  }))

  const stats = [
    { label: "Propiedades", value: count, icon: Building2 },
    { label: "Activas", value: activeCount, icon: Eye },
    { label: "Veces compartidas", value: totalShares, icon: Share2 },
  ]

  return (
    <div className="flex-1 p-6 lg:p-10 max-w-5xl w-full mx-auto">
      {isPostPayment && <UpgradeSuccessToast />}

      {(!onboarding.welcomeModalSeen || !onboarding.dashboardTourCompleted) && (
        <DashboardOnboarding
          name={session.user.name}
          welcomeModalSeen={onboarding.welcomeModalSeen}
          dashboardTourCompleted={onboarding.dashboardTourCompleted}
        />
      )}

      {!onboardingComplete && hasProperty && (
        <OnboardingStepper
          className="mb-8"
          progress={onboardingProgress}
          firstPropertyId={firstPropertyId}
        />
      )}

      {cancelingUntil && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-hairline bg-canvas-soft px-4 py-3">
          <CalendarClock
            className="w-4 h-4 text-body flex-shrink-0 mt-0.5"
            strokeWidth={1.75}
          />
          <p className="text-sm text-body">
            Cancelaste tu plan Pro. Conservas los beneficios hasta el{" "}
            <span className="font-semibold text-ink">
              {formatColombiaDate(cancelingUntil, { day: "numeric", month: "long", year: "numeric" })}
            </span>
            .
          </p>
        </div>
      )}

      {trial && (
        <div className="mb-6 flex items-center gap-4 rounded-2xl border border-hairline bg-canvas-soft px-4 py-3">
          <CalendarClock className="w-4 h-4 text-body flex-shrink-0" strokeWidth={1.75} />
          <p className="flex-1 min-w-0 text-sm text-body">
            {trial.daysLeft === 1 ? "Te queda " : "Te quedan "}
            <span className="font-semibold text-ink">
              {trial.daysLeft === 1 ? "1 día" : `${trial.daysLeft} días`}
            </span>{" "}
            de prueba Pro. Suscríbete para no perder tus beneficios: el primer cobro se hace al suscribirte.
          </p>
          <Button size="sm" className="flex-shrink-0" asChild>
            <Link href="/dashboard/upgrade">Suscribirme</Link>
          </Button>
        </div>
      )}

      {/* Header */}
      <div className="flex items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-sm font-medium text-body mb-1">{greeting(session.user.name)}</p>
          <h1 className="text-3xl sm:text-4xl font-bold text-ink">
            Tus propiedades
          </h1>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {agentProfile?.profilePublished && agentProfile.agentSlug && (
            <Button size="sm" variant="outline" asChild>
              <Link href={`/agente/${agentProfile.agentSlug}`} target="_blank">
                <LinkIcon className="w-4 h-4" />
                <span className="hidden sm:inline">Mi perfil</span>
              </Link>
            </Button>
          )}
          {!isPremium && (
            <Button size="sm" variant="secondary" asChild>
              <Link href="/dashboard/upgrade">
                <Zap className="w-4 h-4" />
                <span className="hidden sm:inline">Activar Pro</span>
                <span className="sm:hidden">Pro</span>
              </Link>
            </Button>
          )}
          {!atLimit && (
            <Button size="sm" asChild>
              <Link href="/dashboard/properties/new">
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">Nueva propiedad</span>
                <span className="sm:hidden">Nueva</span>
              </Link>
            </Button>
          )}
        </div>
      </div>

      {hasProperty && (
        <div className="rounded-2xl bg-elevated grid grid-cols-3 divide-x divide-white/10 mb-6">
          {stats.map((stat) => (
            <div key={stat.label} className="min-w-0 px-3 py-6 sm:px-7 sm:py-7">
              <span className="inline-flex w-8 h-8 rounded-lg bg-white/10 items-center justify-center mb-4">
                <stat.icon className="w-4 h-4 text-white" strokeWidth={2} />
              </span>
              <p className="text-3xl sm:text-5xl font-bold text-white leading-none tabular-nums">
                {stat.value}
              </p>
              <p className="text-xs sm:text-sm text-body font-medium mt-2">{stat.label}</p>
            </div>
          ))}
        </div>
      )}

      {/* Portfolio panel — only for agents with a published profile */}
      {agentProfile?.profilePublished && agentProfile.agentSlug && (
        <div className="mb-6">
          <PortfolioPanel
            url={`${getAppUrl()}/agente/${agentProfile.agentSlug}`}
            name={session.user.name}
          />
        </div>
      )}

      {showReferralPrompt && agentProfile?.agentSlug && (
        <ReferralPrompt
          url={referralUrl(getAppUrl(), agentProfile.agentSlug)}
          location="dashboard"
          className="mb-6"
        />
      )}

      {/* Pro upsell — always visible for free users */}
      {!isPremium && !atLimit && (
        <div className="mb-6 flex items-center gap-4 bg-canvas border border-hairline-strong rounded-2xl px-5 py-4">
          <div className="w-10 h-10 rounded-xl bg-ink flex items-center justify-center flex-shrink-0">
            <Zap className="w-5 h-5 text-white" strokeWidth={1.75} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-ink">Pasa a Pro por {PRO_PRICE_LABEL}/mes</p>
            <p className="text-xs text-body mt-0.5">50 propiedades activas y hasta 20 fotos por propiedad.</p>
          </div>
          <Button size="sm" className="flex-shrink-0 hidden sm:flex" asChild>
            <Link href="/dashboard/upgrade">Activar Pro</Link>
          </Button>
        </div>
      )}

      {/* Plan limit banner */}
      {atLimit && (
        <div className="mb-6 flex items-center gap-4 bg-warning-50 border border-warning-200 rounded-2xl px-5 py-4">
          <div className="w-10 h-10 rounded-xl bg-warning-100 flex items-center justify-center flex-shrink-0">
            <Zap className="w-5 h-5 text-warning-500" strokeWidth={1.75} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-warning-900">{limitTitle}</p>
            <p className="text-xs text-warning-700 mt-0.5">{limitMessage}</p>
          </div>
          <Button size="sm" className="flex-shrink-0 hidden sm:flex" asChild>
            <Link href={upgradeHref}>{upgradeLabel}</Link>
          </Button>
        </div>
      )}

      {/* Properties */}
      {count === 0 ? (
        <div className="bg-white rounded-3xl border border-dashed border-hairline-strong flex flex-col items-center justify-center py-16 px-6 text-center">
          <div className="relative mb-6">
            <div className="w-20 h-20 rounded-3xl bg-canvas-soft flex items-center justify-center">
              <Building2 className="w-9 h-9 text-mute" strokeWidth={1.5} />
            </div>
            <div className="absolute -bottom-1 -right-1 w-7 h-7 bg-ink rounded-full flex items-center justify-center">
              <Plus className="w-4 h-4 text-white" strokeWidth={2.5} />
            </div>
          </div>
          <h3 className="text-xl font-bold text-ink text-balance max-w-sm mb-2">
            {onboardingComplete
              ? "Todavía no tienes propiedades"
              : "Crea tu primera propiedad y compártela por WhatsApp"}
          </h3>
          <p className="text-body text-sm leading-relaxed max-w-xs mb-8">
            Obtén tu link único con vista previa en menos de 60 segundos.
          </p>
          <Button size="default" asChild>
            <Link href="/dashboard/properties/new">
              <Plus className="w-4 h-4" />
              Crear primera propiedad
            </Link>
          </Button>
          {!onboardingComplete && (
            <OnboardingStepper
              className="mt-10 w-full max-w-md"
              progress={onboardingProgress}
              firstPropertyId={firstPropertyId}
            />
          )}
        </div>
      ) : (
        <PropertiesList items={items} />
      )}
    </div>
  )
}
