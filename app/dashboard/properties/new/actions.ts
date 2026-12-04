"use server"

import { getSession } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import type { PropertyInput } from "@/lib/validations/property"
import * as propertyService from "@/lib/services/properties"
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

export async function createProperty(data: PropertyInput): Promise<CreateResult> {
  try {
    const session = await getSession()
    if (!session) return { success: false, error: "Sesión expirada. Vuelve a iniciar sesión." }

    const result = await propertyService.createProperty(session.user, data)
    if (!result.success) return result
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
