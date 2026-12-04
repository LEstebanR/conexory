"use server"

import { getSession } from "@/lib/auth"
import type { PropertyInput } from "@/lib/validations/property"
import * as propertyService from "@/lib/services/properties"
import { reportError } from "@/lib/report-error"

type UpdateResult = { success: true } | { success: false; error: string }

export async function updateProperty(
  propertyId: string,
  data: PropertyInput
): Promise<UpdateResult> {
  try {
    const session = await getSession()
    if (!session) return { success: false, error: "Sesión expirada. Vuelve a iniciar sesión." }

    return await propertyService.updateProperty(session.user, propertyId, data)
  } catch (err) {
    await reportError("updateProperty failed", err)
    return {
      success: false,
      error:
        "No pudimos guardar los cambios. Revisa tu conexión y, si agregaste un video, que el enlace sea de YouTube. Si el problema persiste, recarga la página.",
    }
  }
}
