import { prisma } from "@/lib/prisma"
import { invalidatePublicListings } from "@/lib/public-cache"
import { FREE_PROPERTY_LIMIT } from "@/lib/plans"
import { createPreapproval, getCardToken } from "@/lib/mercadopago"
import { cancelOrphanPreapproval } from "@/lib/orphan-subscriptions"
import { reportError } from "@/lib/report-error"
import { trackEvent } from "@/lib/analytics"

const DAY_MS = 24 * 60 * 60 * 1000

// Statuses under which Mercado Pago is (or was until the paid period ends)
// billing the user: they already pay, so they can't start a second subscription.
const ACTIVE_SUBSCRIPTION_STATUSES = ["active", "canceling"]

export function isActiveSubscriptionStatus(status: string | null | undefined): boolean {
  return status != null && ACTIVE_SUBSCRIPTION_STATUSES.includes(status)
}

export type Trial = { endsAt: Date; daysLeft: number }

// Mercado Pago charges as soon as the preapproval is created, so subscribing
// early gives up the remaining trial days. The in-app nudge waits for the same
// window as the trial_ending email instead of pushing from day one.
export const TRIAL_REMINDER_DAYS = 5

export function isTrialEndingSoon(trial: Trial): boolean {
  return trial.daysLeft <= TRIAL_REMINDER_DAYS
}

// A trial is admin-granted Pro (premiumUntil) still running and not backed by
// a paid subscription — once the user pays, the subscription is what keeps them Pro.
export function trialFrom(
  user: {
    isPremium: boolean
    premiumUntil: Date | null
    subscription: { status: string } | null
  },
  now: Date = new Date(),
): Trial | null {
  if (!user.isPremium || !user.premiumUntil || user.premiumUntil <= now) return null
  if (isActiveSubscriptionStatus(user.subscription?.status)) return null
  return { endsAt: user.premiumUntil, daysLeft: Math.ceil((user.premiumUntil.getTime() - now.getTime()) / DAY_MS) }
}

export async function getTrial(userId: string, now: Date = new Date()): Promise<Trial | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { isPremium: true, premiumUntil: true, subscription: { select: { status: true } } },
  })
  return user ? trialFrom(user, now) : null
}

// Drop a user to Free: clear the premium flag and deactivate properties beyond
// the Free limit (keeping the most recent ones). Used both when a canceled plan
// reaches its period end and when an unpaid one exhausts its grace window.
// Returns how many properties were unpublished.
export async function downgradeToFree(userId: string): Promise<number> {
  const activeProperties = await prisma.property.findMany({
    where: { userId, published: true },
    select: { id: true },
    orderBy: { createdAt: "desc" },
  })
  const idsToDeactivate = activeProperties
    .slice(FREE_PROPERTY_LIMIT)
    .map((p) => p.id)

  await Promise.all([
    prisma.user.update({ where: { id: userId }, data: { isPremium: false } }),
    idsToDeactivate.length > 0
      ? prisma.property.updateMany({
          where: { id: { in: idsToDeactivate } },
          data: { published: false },
        }).then((result) => {
          invalidatePublicListings()
          return result
        })
      : Promise.resolve(),
  ])

  return idsToDeactivate.length
}

export type StartSubscriptionResult =
  | { ok: true }
  | { ok: false; reason: "preapproval_failed" }

// Kicks off a subscription with a card already tokenized client-side
// (cardTokenId) and persists the preapproval id so the webhook (which only
// carries an id, not a full payload) can find the right user later.
//
// Mercado Pago's first charge on an "authorized" preapproval settles
// asynchronously — anywhere from a few minutes to about an hour — which
// would otherwise leave a buyer who just handed over a validated card
// staring at "confirming your payment" for a long time. Since the card was
// already validated moments earlier (that's what "authorized" means here),
// we activate isPremium optimistically instead of waiting for the webhook.
// lastChargeAt stays null until the webhook confirms a real charge — the
// webhook uses that (not just status/currentPeriodEnd) to tell "this is the
// first confirmation" from "this is a renewal", so it still sends the
// welcome-to-Pro email once, and handleDeclined downgrades back to Free if
// that first real charge ends up rejected.
export async function startSubscription({
  userId,
  email,
  backUrl,
  cardTokenId,
}: {
  userId: string
  email: string
  backUrl: string
  cardTokenId: string
}): Promise<StartSubscriptionResult> {
  // Read before creating: the upsert below overwrites mpPreapprovalId, and the
  // preapproval it replaces keeps charging on Mercado Pago's side unless we
  // cancel it. Losing the id first would leave that charge running with no
  // local trace of it.
  const [previous, user] = await Promise.all([
    prisma.subscription.findUnique({
      where: { userId },
      select: { mpPreapprovalId: true },
    }),
    prisma.user.findUnique({ where: { id: userId }, select: { premiumUntil: true } }),
  ])

  const [result, cardToken] = await Promise.all([
    createPreapproval({ userId, email, backUrl, cardTokenId }),
    getCardToken(cardTokenId),
  ])
  if (!result.ok || !result.preapprovalId) {
    await reportError("Subscription checkout failed: preapproval not created", undefined, {
      userId,
      error: result.error ?? "missing_preapproval_id",
    })
    return { ok: false, reason: "preapproval_failed" }
  }

  const authorized = result.status === "authorized"
  const periodEnd = new Date()
  periodEnd.setDate(periodEnd.getDate() + 30)
  const cardBrand = result.cardBrand
  const cardLastFour = cardToken.ok ? cardToken.cardLastFour : undefined

  const [, activated] = await Promise.all([
    prisma.subscription.upsert({
      where: { userId },
      create: {
        userId,
        status: authorized ? "active" : "incomplete",
        mpPreapprovalId: result.preapprovalId,
        currentPeriodEnd: authorized ? periodEnd : null,
        cardBrand,
        cardLastFour,
      },
      update: {
        status: authorized ? "active" : "incomplete",
        mpPreapprovalId: result.preapprovalId,
        currentPeriodEnd: authorized ? periodEnd : null,
        pastDueSince: null,
        cardBrand,
        cardLastFour,
      },
    }),
    authorized
      ? prisma.user.updateMany({ where: { id: userId, isPremium: false }, data: { isPremium: true } })
      : Promise.resolve({ count: 0 }),
  ])

  // A trial user is already isPremium, so the update above doesn't match them;
  // paying is still their upgrade.
  const convertedTrial = authorized && activated.count === 0 && !!user?.premiumUntil && user.premiumUntil > new Date()
  if (activated.count > 0 || convertedTrial) {
    await trackEvent(userId, "upgrade_completed", { source: "card", ...(convertedTrial ? { from_trial: true } : {}) })
  }

  // Only after the new subscription is safely persisted: if cancelling the old
  // one fails, the buyer still ends up subscribed and the daily reconciliation
  // catches the leftover — the reverse order could leave them with neither.
  if (previous?.mpPreapprovalId && previous.mpPreapprovalId !== result.preapprovalId) {
    await cancelOrphanPreapproval({
      preapprovalId: previous.mpPreapprovalId,
      reason: "superseded_preapproval",
      userId,
      payerEmail: email,
      source: "resubscribe",
      detail: { replacedBy: result.preapprovalId },
    })
  }

  return { ok: true }
}
