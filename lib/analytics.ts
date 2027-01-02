import { randomUUID } from "node:crypto"
import { posthogContext } from "./posthog"
import type { SignupSource } from "./attribution"
import type { ReferralPromptLocation } from "./referral"
import { getPostHogServer } from "./posthog-server"
import { sendWithoutBlocking } from "./after"

type FunnelEventProperties = {
  signup_started: Record<string, never>
  signup_completed: { method: "email" | "google"; signup_source: SignupSource | null }
  first_property_created: Record<string, never>
  first_property_shared: Record<string, never>
  upgrade_page_viewed: Record<string, never>
  upgrade_completed: { source: "card" | "webhook"; from_trial?: boolean }
  flyer_tool_generated: { template: string; watermark: boolean; photos: number }
  dashboard_flyer_generated: { template: string }
  referral_prompt_shown: { location: ReferralPromptLocation }
  referral_whatsapp_clicked: { location: ReferralPromptLocation }
  referral_link_copied: { location: ReferralPromptLocation }
  mcp_tool_called: { tool: string; source: "mcp"; success: boolean; client_id: string }
}

export type FunnelEvent = keyof FunnelEventProperties

type PropertiesArg<E extends FunnelEvent> =
  FunnelEventProperties[E] extends Record<string, never> ? [] : [properties: FunnelEventProperties[E]]

async function capture(distinctId: string, event: FunnelEvent, properties: Record<string, unknown>): Promise<void> {
  try {
    const posthog = await getPostHogServer()
    await posthog?.captureImmediate({ distinctId, event, properties: { ...posthogContext(), ...properties } })
  } catch (error) {
    console.error(`[posthog] could not track ${event}:`, error)
  }
}

// Only ids and event properties go to PostHog, never names or emails.
export function trackEvent<E extends FunnelEvent>(userId: string, event: E, ...[properties]: PropertiesArg<E>): Promise<void> {
  return sendWithoutBlocking(() => capture(userId, event, properties ?? {}))
}

// For steps before the user exists: a throwaway id, and no person profile so
// each anonymous event doesn't create (and bill) a person in PostHog.
export function trackAnonymousEvent<E extends FunnelEvent>(event: E, ...[properties]: PropertiesArg<E>): Promise<void> {
  return sendWithoutBlocking(() =>
    capture(randomUUID(), event, { ...(properties ?? {}), $process_person_profile: false }),
  )
}

// Merges the browser's anonymous person (pageviews, CTA clicks) into the new
// user, so a funnel from the landing can end on signup_completed.
async function linkAnonymousId(userId: string, anonymousId: string): Promise<void> {
  try {
    const posthog = await getPostHogServer()
    await posthog?.identifyImmediate({ distinctId: userId, properties: { $anon_distinct_id: anonymousId } })
  } catch (error) {
    console.error("[posthog] could not link the anonymous id:", error)
  }
}

// Google sign-ups arrive already verified; email/password ones start unverified.
export function trackSignupCompleted(
  user: { id: string; emailVerified: boolean },
  signupSource: SignupSource | null = null,
  anonymousId: string | null = null
): Promise<void> {
  return sendWithoutBlocking(async () => {
    if (anonymousId) await linkAnonymousId(user.id, anonymousId)
    await capture(user.id, "signup_completed", {
      method: user.emailVerified ? "google" : "email",
      signup_source: signupSource,
    })
  })
}
