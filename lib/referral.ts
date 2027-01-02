export const REFERRAL_PROMPT_LOCATIONS = ["share_banner", "dashboard"] as const
export type ReferralPromptLocation = (typeof REFERRAL_PROMPT_LOCATIONS)[number]

export const REFERRAL_PROMPT_EVENTS = [
  "referral_prompt_shown",
  "referral_whatsapp_clicked",
  "referral_link_copied",
] as const
export type ReferralPromptEvent = (typeof REFERRAL_PROMPT_EVENTS)[number]

export function referralUrl(appUrl: string, agentSlug: string): string {
  return `${appUrl}/register?ref=${encodeURIComponent(agentSlug)}`
}

export function referralWhatsappMessage(url: string): string {
  return `Hola, te recomiendo Conexory: creo fichas de mis propiedades en menos de un minuto y las comparto por WhatsApp con un link y vista previa. Regístrate gratis con mi link:\n\n${url}`
}

export function referralWhatsappUrl(url: string): string {
  return `https://wa.me/?text=${encodeURIComponent(referralWhatsappMessage(url))}`
}

type ReferralPromptState = {
  referralPromptDismissed: boolean
  agentSlug: string | null | undefined
}

// Right after a share, which is at least the agent's first one. Without a slug
// there is no referral link to offer.
export function shouldOfferReferralOnShare({ referralPromptDismissed, agentSlug }: ReferralPromptState): boolean {
  return !referralPromptDismissed && !!agentSlug
}

// Offered only once the agent has shared a property (they've seen the value),
// until they close it.
export function shouldShowReferralPrompt({
  firstPropertyShared,
  ...state
}: ReferralPromptState & { firstPropertyShared: boolean }): boolean {
  return firstPropertyShared && shouldOfferReferralOnShare(state)
}

// The card hides only after the server confirms; a rejected call or an expired
// session keeps it open so the agent can retry.
export async function confirmDismissal(dismiss: () => Promise<{ ok: boolean }>): Promise<boolean> {
  try {
    return (await dismiss()).ok
  } catch {
    return false
  }
}
