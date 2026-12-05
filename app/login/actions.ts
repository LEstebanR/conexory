"use server"

import { redirect } from "next/navigation"
import { headers } from "next/headers"
import { isAPIError } from "better-auth/api"
import { auth } from "@/lib/auth"
import { oauthRedirectURL } from "@/lib/oauth-query"
import { oauthRequestContext } from "@/lib/oauth-request"
import { loginSchema, type LoginErrors } from "@/lib/schemas/auth.schema"

const AUTH_ERRORS: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "Email o contraseña incorrectos.",
  EMAIL_NOT_VERIFIED: "Verifica tu email antes de continuar.",
  TOO_MANY_REQUESTS: "Demasiados intentos. Espera unos minutos.",
}

export type LoginState = { error?: string; errors?: LoginErrors }

export async function loginAction(
  _prev: LoginState,
  formData: FormData
): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    oauthQuery: formData.get("oauth_query") || undefined,
  })

  if (!parsed.success) {
    const errors: LoginErrors = {}
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "") as keyof LoginErrors
      if (key && !errors[key]) errors[key] = issue.message
    }
    return { errors }
  }

  const { oauthQuery, ...credentials } = parsed.data
  // Not in signInEmail's typed body: the oauth-provider plugin reads it in a
  // before-hook to resume an MCP authorization after the agent logs in.
  const body = { ...credentials, oauth_query: oauthQuery }
  let oauthRedirect: string | undefined
  try {
    const result = await auth.api.signInEmail({
      body,
      ...(oauthQuery ? await oauthRequestContext("/sign-in/email") : { headers: await headers() }),
    })
    oauthRedirect = oauthRedirectURL(result)
  } catch (error) {
    if (isAPIError(error)) {
      return {
        error:
          AUTH_ERRORS[error.body?.code ?? ""] ??
          "Email o contraseña incorrectos.",
      }
    }
    throw error
  }

  if (oauthRedirect) redirect(oauthRedirect)

  const redirectTo = formData.get("redirect")
  const destination =
    typeof redirectTo === "string" && redirectTo.startsWith("/")
      ? redirectTo
      : "/dashboard"
  redirect(destination)
}
