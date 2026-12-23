import Link from "next/link"
import { Suspense } from "react"
import { Check, CreditCard, Zap, ShieldCheck, CheckCircle2, AlertTriangle, Sparkles, CalendarClock } from "lucide-react"
import { getSession } from "@/lib/auth"
import { redirectToLogin } from "@/lib/redirect-to-login"
import { prisma } from "@/lib/prisma"
import { Button } from "@/components/ui/button"
import { SubscribeCardForm } from "./subscribe-card-form"
import { ChangeCardForm } from "./change-card-form"
import { UpgradeErrorToast } from "./upgrade-error-toast"
import { hasProAccess, PRO_PRICE_LABEL, PRO_VALUE_POINTS } from "@/lib/plans"
import { SUPPORT_EMAIL } from "@/lib/urls"
import { trackEvent } from "@/lib/analytics"
import { getTrial } from "@/lib/subscription"
import type { Metadata } from "next"
import { formatColombiaDate } from "@/lib/dates"

const CARD_BRAND_NAMES: Record<string, string> = {
  master: "Mastercard",
  visa: "Visa",
  amex: "American Express",
  diners: "Diners Club",
}

function formatCardBrand(brand: string): string {
  return CARD_BRAND_NAMES[brand] ?? brand.charAt(0).toUpperCase() + brand.slice(1)
}

export const metadata: Metadata = {
  title: "Plan Pro",
}

const PRO_FEATURES = [
  "Hasta 50 propiedades activas",
  "Hasta 20 fotos por propiedad",
  "Link único por propiedad",
  "Vista pública para tus clientes",
]

const PLAN_SUPPORT_MAILTO = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("Ayuda con mi plan Conexory")}`

function formatDate(date: Date) {
  return formatColombiaDate(date, { day: "numeric", month: "long", year: "numeric" })
}

export default async function UpgradePage() {
  const session = await getSession()
  if (!session) return redirectToLogin()

  // A trial user is Pro without paying: they get the offer, not plan management.
  const trial = session.user.isPremium ? await getTrial(session.user.id) : null
  const showsOffer = trial !== null || !hasProAccess(session.user)

  // Pro users land here to manage their plan; only the offer counts as a funnel step.
  if (showsOffer) await trackEvent(session.user.id, "upgrade_page_viewed")

  if (!showsOffer) {
    const subscription = await prisma.subscription.findUnique({
      where: { userId: session.user.id },
      select: { currentPeriodEnd: true, createdAt: true, status: true, cardBrand: true, cardLastFour: true },
    })
    const isCanceling = subscription?.status === "canceling"
    const isPastDue = subscription?.status === "past_due"

    return (
      <div className="flex-1 flex items-start justify-center p-6 lg:p-10">
        <div className="w-full max-w-sm">
          <div className="mb-6 text-center">
            <div
              className={`inline-flex items-center justify-center w-12 h-12 rounded-2xl mb-4 ${isPastDue ? "bg-warning-100" : "bg-ink"}`}
            >
              {isPastDue ? (
                <AlertTriangle className="w-5 h-5 text-warning-600" strokeWidth={2} />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-white" strokeWidth={2} />
              )}
            </div>
            <h1 className="text-2xl font-bold text-ink">
              {isPastDue ? "No pudimos procesar tu pago" : isCanceling ? "Suscripción cancelada" : "Plan Pro activo"}
            </h1>
            <p className="text-sm text-body mt-1">
              {isPastDue
                ? "Tu plan Pro pasará a Free automáticamente"
                : isCanceling
                ? "Conservas los beneficios Pro hasta el fin del período"
                : "Estás disfrutando de todos los beneficios Pro"}
            </p>
          </div>

          <div className="rounded-3xl bg-ink text-white p-7">
            <ul className="space-y-3 mb-7">
              {PRO_FEATURES.map((f) => (
                <li key={f} className="flex items-center gap-3 text-sm text-white/80">
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-white/15 flex-shrink-0">
                    <Check className="w-2.5 h-2.5 text-white" strokeWidth={3} />
                  </span>
                  {f}
                </li>
              ))}
            </ul>

            <div className="mb-6 pb-6 border-b border-white/10">
              {subscription?.cardBrand || subscription?.cardLastFour ? (
                <div className="flex items-center gap-3 mb-1">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 flex-shrink-0">
                    <CreditCard className="w-4 h-4 text-white/70" strokeWidth={1.75} />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-white">
                      {subscription.cardBrand ? formatCardBrand(subscription.cardBrand) : "Tarjeta"}
                      {subscription.cardLastFour ? ` ···· ${subscription.cardLastFour}` : ""}
                    </p>
                    <p className="text-xs text-white/40">
                      {subscription.cardLastFour
                        ? "Se cobra automáticamente cada mes"
                        : "Confirmando los últimos dígitos con Mercado Pago…"}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-white/40 mb-1">
                  Confirmando los datos de tu tarjeta con Mercado Pago…
                </p>
              )}
              {subscription?.currentPeriodEnd && (
                <p className="text-xs text-white/40 mt-3">
                  {isPastDue
                    ? `Se cancela el ${formatDate(subscription.currentPeriodEnd)}`
                    : isCanceling
                    ? `Activo hasta el ${formatDate(subscription.currentPeriodEnd)} · no se renueva`
                    : `Próximo cobro: ${formatDate(subscription.currentPeriodEnd)}`}
                </p>
              )}
            </div>

            {!isCanceling && <ChangeCardForm email={session.user.email} />}

            <div className={!isCanceling ? "mt-3" : undefined}>
              <Button size="lg" variant="secondary" className="w-full" asChild>
                <Link href="/dashboard">Ir al dashboard</Link>
              </Button>
            </div>
          </div>

          <div className="text-center mt-5 flex items-center justify-center gap-3">
            {!isCanceling && !isPastDue && subscription && (
              <>
                <Link
                  href="/dashboard/upgrade/cancel"
                  className="text-xs text-body hover:text-ink transition-colors"
                >
                  Cancelar suscripción
                </Link>
                <span className="text-hairline-strong">·</span>
              </>
            )}
            <a href={PLAN_SUPPORT_MAILTO} className="text-xs text-body hover:text-ink transition-colors">
              ¿Problemas con tu plan? Escríbenos
            </a>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex-1 flex items-start justify-center p-6 lg:p-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-ink mb-4">
            {trial ? (
              <CalendarClock className="w-5 h-5 text-white" strokeWidth={2} />
            ) : (
              <Zap className="w-5 h-5 text-white" strokeWidth={2} />
            )}
          </div>
          <h1 className="text-2xl font-bold text-ink">
            {trial ? `Tu prueba termina el ${formatDate(trial.endsAt)}` : "Pasa a Pro"}
          </h1>
          <p className="text-sm text-body mt-1">
            {trial
              ? "Al suscribirte se hace el primer cobro de inmediato y tu plan se renueva cada mes desde ese día"
              : "Sin permanencia · Cancela cuando quieras"}
          </p>
        </div>

        <div className="rounded-3xl bg-ink text-white p-7">
          <div className="mb-6 pb-6 border-b border-white/10">
            <div className="flex items-baseline gap-1">
              <span className="text-5xl font-bold">{PRO_PRICE_LABEL}</span>
              <span className="text-base font-medium text-white/50">/mes</span>
            </div>
            <p className="text-xs text-white/40 mt-1">COP · facturación mensual</p>
          </div>

          <ul className="space-y-3 mb-7">
            {PRO_FEATURES.map((f) => (
              <li key={f} className="flex items-center gap-3 text-sm text-white/80">
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-white/15 flex-shrink-0">
                  <Check className="w-2.5 h-2.5 text-white" strokeWidth={3} />
                </span>
                {f}
              </li>
              ))}
            </ul>

            <div className="mb-7 border-t border-white/10 pt-6">
              <p className="mb-4 text-[11px] font-bold uppercase tracking-[0.18em] text-white/45">
                Lo que cambia con Pro
              </p>
              <div className="space-y-4">
                {PRO_VALUE_POINTS.map((point, pointIndex) => (
                  <div key={point.title} className="flex gap-3">
                    <span className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-white text-ink">
                      {pointIndex === 0 ? <Sparkles className="h-3 w-3" strokeWidth={2.5} /> : <span className="text-[10px] font-bold">0{pointIndex + 1}</span>}
                    </span>
                    <div>
                      <p className="text-sm font-bold text-white">{point.title}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-white/55">{point.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <p className="text-xs font-medium text-white/50 mb-3">
              {trial
                ? "El primer cobro se hace al suscribirte y se renueva cada mes · Cancela cuando quieras"
                : "Se renueva automáticamente cada mes · Cancela cuando quieras"}
            </p>
            <SubscribeCardForm email={session.user.email} />
        </div>

        <Suspense fallback={null}>
          <UpgradeErrorToast />
        </Suspense>

        <div className="flex items-center justify-center gap-2 mt-4 text-xs text-body">
          <ShieldCheck className="w-3.5 h-3.5" strokeWidth={1.75} />
          Pago seguro con Mercado Pago ·{" "}
          <a href={PLAN_SUPPORT_MAILTO} className="hover:text-ink transition-colors">
            {SUPPORT_EMAIL}
          </a>
        </div>
      </div>
    </div>
  )
}
