"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { getSession } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { setOnboardingFlag } from "@/lib/onboarding-server"
import { reportError } from "@/lib/report-error"
import { trackEvent } from "@/lib/analytics"
import { REFERRAL_PROMPT_EVENTS, REFERRAL_PROMPT_LOCATIONS } from "@/lib/referral"

export async function getIsPremium(): Promise<boolean> {
  const session = await getSession()
  if (!session) return false
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { isPremium: true },
  })
  return user?.isPremium ?? false
}

export async function markWelcomeModalSeen(): Promise<void> {
  const session = await getSession()
  if (!session) return
  await setOnboardingFlag(session.user.id, "welcomeModalSeen")
}

export async function completeDashboardTour(): Promise<void> {
  const session = await getSession()
  if (!session) return
  await setOnboardingFlag(session.user.id, "dashboardTourCompleted")
}

export async function dismissWhatsappStep(): Promise<void> {
  const session = await getSession()
  if (!session) return
  await setOnboardingFlag(session.user.id, "whatsappDismissed")
  revalidatePath("/dashboard", "layout")
}

// Resolves ok only once the dismissal is stored, so the card never looks closed
// while the flag is still false (and would come back on the next load).
export async function dismissReferralPrompt(): Promise<{ ok: boolean }> {
  const session = await getSession()
  if (!session) return { ok: false }
  try {
    await setOnboardingFlag(session.user.id, "referralPromptDismissed")
  } catch (err) {
    await reportError("Referral prompt dismissal could not be saved", err, { userId: session.user.id })
    return { ok: false }
  }
  revalidatePath("/dashboard", "layout")
  return { ok: true }
}

const referralPromptEventSchema = z.object({
  event: z.enum(REFERRAL_PROMPT_EVENTS),
  location: z.enum(REFERRAL_PROMPT_LOCATIONS),
})

export async function trackReferralPromptEvent(event: string, location: string): Promise<void> {
  const session = await getSession()
  if (!session) return
  const parsed = referralPromptEventSchema.safeParse({ event, location })
  if (!parsed.success) return
  await trackEvent(session.user.id, parsed.data.event, { location: parsed.data.location })
}

const feedbackSchema = z.object({
  name: z.string().trim().max(120).optional().or(z.literal("")),
  message: z
    .string()
    .trim()
    .min(3, "Escribe un mensaje")
    .max(2000, "El mensaje es demasiado largo"),
})

export type FeedbackState = { error?: string; success?: boolean } | null

export async function submitFeedback(
  _prev: FeedbackState,
  formData: FormData,
): Promise<FeedbackState> {
  const session = await getSession()
  if (!session) return { error: "Sesión expirada. Vuelve a iniciar sesión." }

  const result = feedbackSchema.safeParse({
    name: formData.get("name") ?? "",
    message: formData.get("message"),
  })
  if (!result.success) return { error: result.error.issues[0].message }

  try {
    await prisma.feedback.create({
      data: {
        userId: session.user.id,
        name: result.data.name || null,
        message: result.data.message,
      },
    })
  } catch (err) {
    await reportError("Feedback could not be saved", err, { userId: session.user.id })
    return { error: "No pudimos guardar tu feedback. Intenta de nuevo." }
  }

  return { success: true }
}
