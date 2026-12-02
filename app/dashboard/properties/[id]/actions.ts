"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { getSession } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import * as propertyService from "@/lib/services/properties"
import { setOnboardingFlag } from "@/lib/onboarding-server"
import { trackEvent } from "@/lib/analytics"
import { generateShareMessage as generateShareMessageWithAI } from "@/lib/share-message"
import { SHARE_INFO_IDS, SHARE_MESSAGE_KINDS } from "@/lib/share-message-options"
import { hasProAccess, aiMessageLimit } from "@/lib/plans"
import { reportError } from "@/lib/report-error"

export async function togglePublished(
  propertyId: string,
  published: boolean
): Promise<{ success: true } | { success: false; error: string }> {
  const session = await getSession()
  if (!session) return { success: false, error: "Sesión expirada. Vuelve a iniciar sesión." }

  return propertyService.setPublished(session.user, propertyId, published)
}

export async function togglePinned(
  propertyId: string
): Promise<{ success: true } | { success: false; error: string }> {
  const session = await getSession()
  if (!session) return { success: false, error: "Sesión expirada. Vuelve a iniciar sesión." }

  const result = await propertyService.togglePinned(session.user, propertyId)
  if (!result.success) return result

  revalidatePath(`/dashboard/properties/${propertyId}`)
  return { success: true }
}

export async function toggleShowContact(propertyId: string, showContact: boolean) {
  const session = await getSession()
  if (!session) throw new Error("No autenticado")

  await propertyService.setShowContact(session.user, propertyId, showContact)
}

export async function incrementShares(propertyId: string) {
  const session = await getSession()
  if (!session) return
  // Scope to the owner so the counter can't be inflated for someone else's property.
  const { count } = await prisma.property.updateMany({
    where: { id: propertyId, userId: session.user.id },
    data: { shares: { increment: 1 } },
  })
  if (count > 0) {
    const isFirstShare = await setOnboardingFlag(session.user.id, "firstPropertyShared").catch(() => false)
    if (isFirstShare) await trackEvent(session.user.id, "first_property_shared")
  }
}

const GenerateMessageSchema = z.object({
  propertyId: z.string().min(1),
  kind: z.enum(SHARE_MESSAGE_KINDS),
  include: z.array(z.enum(SHARE_INFO_IDS)).max(SHARE_INFO_IDS.length).default([...SHARE_INFO_IDS]),
})

export async function generateShareMessage(input: {
  propertyId: string
  kind: string
  include?: string[]
}): Promise<{ message: string; usedToday?: number; limit?: number } | { error: string }> {
  try {
    const session = await getSession()
    if (!session) return { error: "No autenticado" }
    if (!hasProAccess(session.user)) return { error: "Generar con IA es una función Pro" }

    const parsed = GenerateMessageSchema.safeParse(input)
    if (!parsed.success) return { error: "Solicitud inválida" }

    const isAdmin = session.user.role === "admin"

    if (!isAdmin) {
      const now = new Date()
      const todayUTC = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
      const dbUser = await prisma.user.findUnique({
        where: { id: session.user.id },
        select: { aiMessagesUsedToday: true, aiMessagesResetAt: true },
      })
      if (!dbUser) return { error: "Usuario no encontrado" }
      const needsReset = !dbUser.aiMessagesResetAt || dbUser.aiMessagesResetAt < todayUTC
      const usedToday = needsReset ? 0 : dbUser.aiMessagesUsedToday
      const limit = aiMessageLimit(session.user.isPremium)
      if (usedToday >= limit) {
        return { error: `Alcanzaste el límite de ${limit} mensajes generados con IA por día. Usaremos una plantilla por ahora, mañana se reactivan los mensajes con IA.` }
      }
    }

    const property = await prisma.property.findUnique({
      where: { id: parsed.data.propertyId, userId: session.user.id },
    })
    if (!property) return { error: "Propiedad no encontrada" }

    const message = await generateShareMessageWithAI(property, parsed.data.kind, parsed.data.include, session.user.name)
    if (!message) {
      return { error: "No pudimos generar el mensaje. Usamos una plantilla por ahora, inténtalo de nuevo más tarde." }
    }

    if (!isAdmin) {
      const now = new Date()
      const todayUTC = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
      const dbUser = await prisma.user.findUnique({
        where: { id: session.user.id },
        select: { aiMessagesUsedToday: true, aiMessagesResetAt: true },
      })
      const needsReset = !dbUser?.aiMessagesResetAt || dbUser.aiMessagesResetAt < todayUTC
      const newCount = needsReset ? 1 : (dbUser?.aiMessagesUsedToday ?? 0) + 1
      await prisma.user.update({
        where: { id: session.user.id },
        data: {
          aiMessagesUsedToday: newCount,
          aiMessagesResetAt: todayUTC,
        },
      })
      return { message, usedToday: newCount, limit: aiMessageLimit(session.user.isPremium) }
    }

    return { message }
  } catch (err) {
    await reportError("generateShareMessage failed", err, { propertyId: input.propertyId })
    return { error: "No pudimos generar el mensaje. Inténtalo de nuevo." }
  }
}

export async function deleteProperty(propertyId: string) {
  const session = await getSession()
  if (!session) throw new Error("No autenticado")

  let result: Awaited<ReturnType<typeof propertyService.deleteProperty>>
  try {
    result = await propertyService.deleteProperty(session.user, propertyId)
  } catch (err) {
    console.error("deleteProperty failed:", err)
    throw err
  }
  if (!result.success) throw new Error(result.error)
}
