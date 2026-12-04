"use server"

import { redirect } from "next/navigation"
import { isAPIError } from "better-auth/api"
import { z } from "zod"
import { auth } from "@/lib/auth"
import { oauthRedirectURL } from "@/lib/oauth-query"
import { oauthRequestContext } from "@/lib/oauth-request"

const consentSchema = z.object({
  accept: z.enum(["true", "false"]),
  oauthQuery: z.string().min(1).max(4096),
})

export type ConsentState = { error?: string }

const EXPIRED = "La solicitud de autorización expiró. Vuelve a conectar Conexory desde tu asistente."

export async function consentAction(
  _prev: ConsentState,
  formData: FormData
): Promise<ConsentState> {
  const parsed = consentSchema.safeParse({
    accept: formData.get("accept"),
    oauthQuery: formData.get("oauth_query"),
  })
  if (!parsed.success) return { error: EXPIRED }

  let destination: string | undefined
  try {
    const result = await auth.api.oauth2Consent({
      body: { accept: parsed.data.accept === "true", oauth_query: parsed.data.oauthQuery },
      ...(await oauthRequestContext("/oauth2/consent")),
    })
    destination = oauthRedirectURL(result)
  } catch (error) {
    if (isAPIError(error)) return { error: EXPIRED }
    throw error
  }

  if (!destination) return { error: EXPIRED }
  redirect(destination)
}
