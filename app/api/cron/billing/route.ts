import { prisma } from "@/lib/prisma"
import { downgradeToFree, isActiveSubscriptionStatus } from "@/lib/subscription"
import { claimLifecycleEmail } from "@/lib/lifecycle"
import { searchLivePreapprovals } from "@/lib/mercadopago"
import {
  classifyPreapproval,
  cancelOrphanPreapproval,
  type OrphanReason,
} from "@/lib/orphan-subscriptions"
import { sendRenewalReminder, sendSubscriptionCancelled, sendTrialEnded, sendTrialEnding } from "@/lib/email"
import { reportError } from "@/lib/report-error"

// Daily billing job (scheduled in vercel.json). Mercado Pago drives the
// recurring charges itself (unlike Wompi) and reports outcomes via
// /api/webhooks/mercadopago, so this route no longer charges anything — it's
// left with the parts Mercado Pago doesn't do for us: reminding users before
// a renewal, and downgrading accounts whose cancellation/decline already
// landed via webhook.
export const dynamic = "force-dynamic"

const REMINDER_DAYS = 3
const TRIAL_REMINDER_DAYS = 5

// Ceiling on how many subscriptions one run may cancel at Mercado Pago. A bug
// in the classification, or a database that answers but with the wrong data,
// would otherwise be able to cancel the whole customer base in a single pass.
// Anything above this is reported instead of acted on.
const MAX_ORPHAN_CANCELS_PER_RUN = 10

function isAuthorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET ?? ""
  if (!secret) return false
  return req.headers.get("authorization") === `Bearer ${secret}`
}

function daysFromNow(days: number): Date {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d
}

export async function GET(req: Request) {
  if (!isAuthorized(req)) {
    return new Response(null, { status: 401 })
  }

  const now = new Date()
  const summary = {
    reminded: 0,
    trialReminded: 0,
    downgraded: 0,
    canceled: 0,
    manualExpired: 0,
    trialEndedNotified: 0,
    orphansCanceled: 0,
  }

  await sendReminders(now, summary)
  await sendTrialReminders(now, summary)
  await expireCanceled(now, summary)
  await downgradeExpired(now, summary)
  await expireManualPro(now, summary)
  await cancelOrphanSubscriptions(summary)

  return Response.json({ ok: true, ...summary })
}

// A user who subscribed before a decline or cancellation keeps the trial they
// were already given: the subscription ending must not cut it short.
// expireManualPro downgrades them when the trial itself ends.
function hasRunningTrial(user: { premiumUntil: Date | null }, now: Date): boolean {
  return !!user.premiumUntil && user.premiumUntil > now
}

// Plans the user canceled: keep them Pro until the paid period ends, then drop
// to Free on/after currentPeriodEnd (never before — see the timezone note below).
async function expireCanceled(
  now: Date,
  summary: { canceled: number },
) {
  const due = await prisma.subscription.findMany({
    where: { status: "canceling", currentPeriodEnd: { lt: now } },
    select: { id: true, userId: true, user: { select: { premiumUntil: true } } },
  })

  for (const sub of due) {
    if (!hasRunningTrial(sub.user, now)) await downgradeToFree(sub.userId)
    await prisma.subscription.update({
      where: { id: sub.id },
      data: { status: "cancelled", endedAt: now },
    })
    summary.canceled++
  }
}

async function sendReminders(
  now: Date,
  summary: { reminded: number },
) {
  const due = await prisma.subscription.findMany({
    where: {
      status: "active",
      renewalReminderSentAt: null,
      currentPeriodEnd: { gt: now, lte: daysFromNow(REMINDER_DAYS) },
    },
    select: {
      id: true,
      currentPeriodEnd: true,
      mpPreapprovalId: true,
      user: { select: { email: true, name: true } },
    },
  })

  for (const sub of due) {
    if (!sub.currentPeriodEnd) continue
    await sendRenewalReminder(
      sub.user.email,
      sub.user.name,
      sub.currentPeriodEnd,
      !!sub.mpPreapprovalId,
    ).catch(() => null)
    await prisma.subscription.update({
      where: { id: sub.id },
      data: { renewalReminderSentAt: now },
    })
    summary.reminded++
  }
}

async function downgradeExpired(
  now: Date,
  summary: { downgraded: number },
) {
  // No grace window: pastDueSince is stamped at the failed renewal charge (at/after
  // currentPeriodEnd), so any past_due sub is downgraded on this very run — or, for
  // a decline that arrived via webhook after this run started, on the next one.
  const expired = await prisma.subscription.findMany({
    where: {
      status: "past_due",
      pastDueSince: { lte: now },
    },
    select: { id: true, userId: true, user: { select: { email: true, name: true, premiumUntil: true } } },
  })

  for (const sub of expired) {
    const keepsTrial = hasRunningTrial(sub.user, now)
    if (!keepsTrial) await downgradeToFree(sub.userId)
    await prisma.subscription.update({
      where: { id: sub.id },
      data: { status: "expired", endedAt: now },
    })
    if (keepsTrial) continue
    await sendSubscriptionCancelled(sub.user.email, sub.user.name).catch(() => null)
    summary.downgraded++
  }
}

// Admin-granted manual Pro (a trial) about to run out with no paid
// subscription behind it: one heads-up per user, with a link to subscribe.
async function sendTrialReminders(
  now: Date,
  summary: { trialReminded: number },
) {
  const due = await prisma.user.findMany({
    where: {
      isPremium: true,
      premiumUntil: { gt: now, lte: daysFromNow(TRIAL_REMINDER_DAYS) },
      NOT: { subscription: { is: { status: { in: ["active", "canceling"] } } } },
      lifecycleEmails: { none: { kind: "trial_ending" } },
    },
    select: { id: true, email: true, name: true, premiumUntil: true },
  })

  for (const user of due) {
    if (!user.premiumUntil) continue
    if (!(await claimLifecycleEmail(user.id, "trial_ending"))) continue
    await sendTrialEnding(user.email, user.name, user.premiumUntil).catch((err) =>
      reportError("Trial ending email failed", err, { userId: user.id }),
    )
    summary.trialReminded++
  }
}

// Admin-granted manual Pro with a premiumUntil date that has passed.
// If the user also has an active subscription, keep isPremium and just clear
// the manual date so the real subscription continues uninterrupted.
async function expireManualPro(
  now: Date,
  summary: { manualExpired: number; trialEndedNotified: number },
) {
  const expired = await prisma.user.findMany({
    where: { isPremium: true, premiumUntil: { lte: now } },
    select: {
      id: true,
      email: true,
      name: true,
      subscription: { select: { status: true } },
    },
  })

  for (const user of expired) {
    if (isActiveSubscriptionStatus(user.subscription?.status)) {
      await prisma.user.update({
        where: { id: user.id },
        data: { premiumUntil: null },
      })
    } else {
      const unpublished = await downgradeToFree(user.id)
      await prisma.user.update({
        where: { id: user.id },
        data: { premiumUntil: null },
      })
      if (await claimLifecycleEmail(user.id, "trial_ended")) {
        await sendTrialEnded(user.email, user.name, unpublished).catch((err) =>
          reportError("Trial ended email failed", err, { userId: user.id }),
        )
        summary.trialEndedNotified++
      }
    }
    summary.manualExpired++
  }
}

// Reconciles what Mercado Pago is still about to charge against who is actually
// entitled to be charged. This is the only safety net for a subscription whose
// local trace is gone entirely — deleting a user row cascades its subscription
// away, taking mpPreapprovalId with it, while Mercado Pago happily keeps
// billing the card every month. Running daily means an orphan is caught well
// before its next monthly charge.
async function cancelOrphanSubscriptions(summary: { orphansCanceled: number }) {
  const live = await searchLivePreapprovals()
  if (!live.ok || !live.results) {
    // Never infer "no live subscriptions" from a failed lookup.
    await reportError("Orphan reconciliation skipped: preapproval search failed", undefined, {
      error: live.error,
    })
    return
  }

  type Orphan = {
    preapproval: (typeof live.results)[number]
    reason: OrphanReason
    userId: string | null
  }
  const orphans: Orphan[] = []

  for (const preapproval of live.results) {
    // A database error here must abort the sweep, not be read as "this user
    // does not exist" — that mistake cancels paying customers.
    const verdict = await classifyPreapproval({
      id: preapproval.id,
      externalReference: preapproval.externalReference,
      dateCreated: preapproval.dateCreated,
    }).catch(async (err) => {
      await reportError("Orphan reconciliation aborted: classification failed", err, {
        preapprovalId: preapproval.id,
      })
      return null
    })
    if (!verdict) return
    if (verdict.orphaned) {
      orphans.push({ preapproval, reason: verdict.reason, userId: verdict.userId })
    }
  }

  if (orphans.length > MAX_ORPHAN_CANCELS_PER_RUN) {
    await reportError("Orphan reconciliation aborted: too many candidates", undefined, {
      candidates: orphans.length,
      limit: MAX_ORPHAN_CANCELS_PER_RUN,
      preapprovalIds: orphans.map((o) => o.preapproval.id),
    })
    return
  }

  for (const { preapproval, reason, userId } of orphans) {
    const { cancelled } = await cancelOrphanPreapproval({
      preapprovalId: preapproval.id,
      reason,
      userId,
      payerEmail: preapproval.payerEmail,
      source: "cron",
      detail: { preapprovalStatus: preapproval.status },
    })
    if (cancelled) summary.orphansCanceled++
  }
}
