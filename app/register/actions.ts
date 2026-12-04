"use server"

import { redirect } from "next/navigation"
import { headers } from "next/headers"
import { isAPIError } from "better-auth/api"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { generateAgentSlug } from "@/lib/agent-slug"
import { trackAnonymousEvent } from "@/lib/analytics"
import { oauthRedirectURL } from "@/lib/oauth-query"
import { oauthRequestContext } from "@/lib/oauth-request"
import { registerSchema, type RegisterErrors } from "@/lib/schemas/auth.schema"

const AUTH_ERRORS: Record<string, string> = {
  EMAIL_ALREADY_EXISTS: "Ya existe una cuenta con este email. ¿Quieres iniciar sesión?",
  USER_ALREADY_EXISTS: "Ya existe una cuenta con este email. ¿Quieres iniciar sesión?",
  WEAK_PASSWORD: "La contraseña es muy débil. Usa al menos 8 caracteres.",
  TOO_MANY_REQUESTS: "Demasiados intentos. Espera unos minutos.",
  INVALID_EMAIL: "El correo electrónico no es válido.",
}

export type RegisterState = { error?: string; errors?: RegisterErrors }

export async function registerAction(
  _prev: RegisterState,
  formData: FormData
): Promise<RegisterState> {
  await trackAnonymousEvent("signup_started")

  const parsed = registerSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
    terms: formData.get("terms"),
    oauthQuery: formData.get("oauth_query") || undefined,
  })

  if (!parsed.success) {
    const errors: RegisterErrors = {}
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "") as keyof RegisterErrors
      if (key && !errors[key]) errors[key] = issue.message
    }
    return { errors }
  }

  const { name, email, password, oauthQuery } = parsed.data

  const redirectTo = formData.get("redirect")
  const destination =
    typeof redirectTo === "string" && redirectTo.startsWith("/")
      ? redirectTo
      : "/dashboard"

  // oauth_query isn't in signUpEmail's typed body: the oauth-provider plugin
  // reads it to resume an MCP authorization started before sign-up.
  const body = { name, email, password, callbackURL: destination, oauth_query: oauthQuery }
  let oauthRedirect: string | undefined
  try {
    const result = await auth.api.signUpEmail({
      body,
      ...(oauthQuery ? await oauthRequestContext("/sign-up/email") : { headers: await headers() }),
    })
    oauthRedirect = oauthRedirectURL(result)
    // Generate agent slug for the new user (best-effort, non-blocking)
    const newUser = await prisma.user.findUnique({ where: { email }, select: { id: true } })
    if (newUser) {
      const slug = await generateAgentSlug(name, prisma)
      const data: { agentSlug: string; referredById?: string } = { agentSlug: slug }

      const ref = formData.get("ref")
      if (typeof ref === "string" && ref.trim()) {
        const referrer = await prisma.user.findUnique({
          where: { agentSlug: ref.trim() },
          select: { id: true },
        })
        if (referrer) data.referredById = referrer.id
      }

      await prisma.user.update({ where: { id: newUser.id }, data })
    }
  } catch (error) {
    if (isAPIError(error)) {
      return {
        error:
          AUTH_ERRORS[error.body?.code ?? ""] ?? "Algo salió mal. Intenta de nuevo.",
      }
    }
    throw error
  }

  redirect(oauthRedirect ?? destination)
}
