"use server"

import { getSession } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import type { PropertyInput } from "@/lib/validations/property"
import * as propertyService from "@/lib/services/properties"
import * as profileService from "@/lib/services/profile"
import { reportError } from "@/lib/report-error"

export async function getEnglishProfileStatus(): Promise<boolean> {
  const session = await getSession()
  if (!session) return false
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { bioEn: true },
  })
  return !!user?.bioEn
}

type CreateResult = { success: true; id: string } | { success: false; error: string }

export async function createProperty(data: PropertyInput, whatsapp = ""): Promise<CreateResult> {
  try {
    const session = await getSession()
    if (!session) return { success: false, error: "Sesión expirada. Vuelve a iniciar sesión." }

    // Validated before creating so a mistyped number never leaves a property
    // published without the phone the agent meant to add.
    const phone = profileService.OptionalWhatsappSchema.safeParse(whatsapp)
    if (!phone.success) return { success: false, error: phone.error.issues[0].message }

    const result = await propertyService.createProperty(session.user, data)
    if (!result.success) return result

    if (phone.data) {
      // Best-effort: the property is already committed, and the agent can
      // still add the number from settings.
      await profileService
        .saveWhatsappIfMissing(session.user.id, phone.data)
        .catch((err) => reportError("createProperty: saving WhatsApp failed", err, { userId: session.user.id }))
    }
    return { success: true, id: result.id }
  } catch (err) {
    await reportError("createProperty failed", err)
    return {
      success: false,
      error:
        "No pudimos guardar la propiedad. Revisa tu conexión y, si agregaste un video, que el enlace sea de YouTube. Si el problema persiste, recarga la página.",
    }
  }
}
