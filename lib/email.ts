import { Resend } from "resend"
import type { ReactElement } from "react"
import { getAppUrl, SUPPORT_EMAIL } from "@/lib/urls"
import { SubscriptionConfirmationEmail } from "@/emails/subscription-confirmation"
import { PaymentFailedEmail } from "@/emails/payment-failed"
import { SubscriptionCancelledEmail } from "@/emails/subscription-cancelled"
import { RenewalReminderEmail } from "@/emails/renewal-reminder"
import { ResetPasswordEmail } from "@/emails/reset-password"
import { VerifyEmailEmail } from "@/emails/verify-email"
import { WelcomeEmail } from "@/emails/welcome"
import { PropertyLimitReachedEmail } from "@/emails/property-limit-reached"
import { ReengagementEmail } from "@/emails/reengagement"
import { WinbackEmail } from "@/emails/winback"
import { TrialEndingEmail } from "@/emails/trial-ending"
import { TrialEndedEmail } from "@/emails/trial-ended"
import { FREE_PROPERTY_LIMIT } from "@/lib/plans"
import { oneClickUnsubscribeUrl, unsubscribePageUrl } from "@/lib/unsubscribe"
import { formatColombiaDate } from "@/lib/dates"
import { reportError } from "@/lib/report-error"

// Instantiated lazily inside each function so the build doesn't require
// RESEND_API_KEY at module-load time (Next.js collects route data during build).
// Must be a verified Resend domain — gmail.com can't be verified, so sending
// from it returns 403.
const FROM = "Conexory <no-reply@conexory.com>"

function resend() {
  return new Resend(process.env.RESEND_API_KEY)
}

type Message = { to: string; subject: string; react: ReactElement; headers?: Record<string, string> }

// .test is a reserved TLD (RFC 2606) that can never receive mail; E2E users
// live under it, so sending would only burn Resend quota and bounce.
function isUndeliverable(to: string) {
  return to.toLowerCase().endsWith(".test")
}

// The E2E dev server sets this so no test run can email a real inbox, whatever
// address a spec uses. Ignored in production so a stray env var can't
// silently stop real mail.
function emailDeliveryDisabled() {
  return process.env.NODE_ENV !== "production" && process.env.DISABLE_EMAIL_DELIVERY === "1"
}

// Resend reports failures in the returned { error } instead of throwing, so
// without this check a failed reset or verification email leaves no trace.
// The recipient stays out of the report.
async function deliver(template: string, message: Message) {
  if (emailDeliveryDisabled() || isUndeliverable(message.to)) return
  // Only SUPPORT_EMAIL receives mail on conexory.com: a reply to no-reply@
  // would bounce, so replies are routed to support.
  const { error } = await resend().emails.send({ from: FROM, replyTo: SUPPORT_EMAIL, ...message })
  if (error) {
    await reportError(`Email failed to send: ${template}`, undefined, {
      template,
      errorName: error.name,
      errorMessage: redactEmails(error.message),
    })
  }
}

function redactEmails(text: string) {
  return text.replace(/[^\s@<>"']+@[^\s@<>"']+/g, "[email]")
}

export async function sendWelcome(email: string, name: string) {
  const appUrl = getAppUrl()
  await deliver("welcome", {
    to: email,
    subject: "Bienvenido a Conexory",
    react: WelcomeEmail({ name, appUrl }),
  })
}

export async function sendSubscriptionConfirmation(email: string, name: string) {
  const appUrl = getAppUrl()
  await deliver("subscription_confirmation", {
    to: email,
    subject: "¡Bienvenido a Conexory Pro!",
    react: SubscriptionConfirmationEmail({ name, appUrl }),
  })
}

export async function sendPaymentFailed(email: string, name: string) {
  const appUrl = getAppUrl()
  await deliver("payment_failed", {
    to: email,
    subject: "No pudimos cobrar tu plan Pro de Conexory",
    react: PaymentFailedEmail({ name, appUrl }),
  })
}

export async function sendRenewalReminder(
  email: string,
  name: string,
  periodEnd: Date,
  hasPaymentMethod: boolean,
) {
  const appUrl = getAppUrl()
  const date = formatColombiaDate(periodEnd, {
    day: "numeric",
    month: "long",
  })
  await deliver("renewal_reminder", {
    to: email,
    subject: "Tu plan Pro de Conexory se renueva pronto",
    react: RenewalReminderEmail({ name, date, hasPaymentMethod, appUrl }),
  })
}

export async function sendSubscriptionCancelled(email: string, name: string) {
  const appUrl = getAppUrl()
  await deliver("subscription_cancelled", {
    to: email,
    subject: "Tu plan Pro de Conexory fue cancelado",
    react: SubscriptionCancelledEmail({ name, appUrl }),
  })
}

// Trial notices are about the account's plan, like the renewal reminder, so
// they go out even to users who opted out of lifecycle emails.
export async function sendTrialEnding(email: string, name: string, endsAt: Date) {
  const appUrl = getAppUrl()
  const date = formatColombiaDate(endsAt, { day: "numeric", month: "long" })
  await deliver("trial_ending", {
    to: email,
    subject: `Tu prueba de Conexory Pro termina el ${date}`,
    react: TrialEndingEmail({ name, date, appUrl }),
  })
}

export async function sendTrialEnded(email: string, name: string, unpublishedCount: number) {
  const appUrl = getAppUrl()
  await deliver("trial_ended", {
    to: email,
    subject: "Tu prueba de Conexory Pro terminó",
    react: TrialEndedEmail({ name, unpublishedCount, appUrl }),
  })
}

export async function sendResetPasswordEmail(email: string, name: string, url: string) {
  const appUrl = getAppUrl()
  await deliver("reset_password", {
    to: email,
    subject: "Recupera tu contraseña de Conexory",
    react: ResetPasswordEmail({ name, url, appUrl }),
  })
}

export async function sendVerificationEmail(email: string, name: string, url: string) {
  const appUrl = getAppUrl()
  await deliver("verify_email", {
    to: email,
    subject: "Confirma tu correo de Conexory",
    react: VerifyEmailEmail({ name, url, appUrl }),
  })
}

type LifecycleRecipient = { id: string; email: string; name: string }

// RFC 8058 one-click headers let Gmail/Outlook show their native "unsubscribe"
// button, which POSTs straight to our endpoint without opening the page.
function lifecycleMessage(
  user: LifecycleRecipient,
  subject: string,
  render: (props: { name: string; appUrl: string; unsubscribeUrl: string }) => Message["react"],
): Message {
  return {
    to: user.email,
    subject,
    react: render({ name: user.name, appUrl: getAppUrl(), unsubscribeUrl: unsubscribePageUrl(user.id) }),
    headers: {
      "List-Unsubscribe": `<${oneClickUnsubscribeUrl(user.id)}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  }
}

export async function sendPropertyLimitReached(user: LifecycleRecipient) {
  await deliver(
    "property_limit_reached",
    lifecycleMessage(
      user,
      `Llegaste a tus ${FREE_PROPERTY_LIMIT} propiedades gratis en Conexory`,
      PropertyLimitReachedEmail,
    ),
  )
}

export async function sendReengagement(user: LifecycleRecipient) {
  await deliver(
    "reengagement",
    lifecycleMessage(user, "Tu primera propiedad en Conexory está a un minuto", ReengagementEmail),
  )
}

export async function sendWinback(user: LifecycleRecipient) {
  await deliver("winback", lifecycleMessage(user, "Tu plan Pro de Conexory te está esperando", WinbackEmail))
}
