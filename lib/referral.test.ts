import { describe, test, expect } from "bun:test"
import { parseOnboarding } from "./onboarding"
import {
  confirmDismissal,
  referralUrl,
  referralWhatsappMessage,
  referralWhatsappUrl,
  shouldOfferReferralOnShare,
  shouldShowReferralPrompt,
} from "./referral"

describe("referralUrl", () => {
  test("points to the register page with the agent slug as ref", () => {
    expect(referralUrl("https://conexory.com", "ana-gomez")).toBe("https://conexory.com/register?ref=ana-gomez")
  })
})

describe("referralWhatsappMessage", () => {
  test("ends with the referral link on its own line", () => {
    const message = referralWhatsappMessage("https://conexory.com/register?ref=ana-gomez")
    expect(message.endsWith("\n\nhttps://conexory.com/register?ref=ana-gomez")).toBe(true)
    expect(message).toContain("Conexory")
  })

  test("carries no reward promise to the invitee", () => {
    expect(referralWhatsappMessage("https://x.test/register?ref=a")).not.toContain("Pro")
  })
})

describe("referralWhatsappUrl", () => {
  test("opens wa.me with the encoded message, whose ref survives decoding", () => {
    const url = referralWhatsappUrl("https://conexory.com/register?ref=ana-gomez")
    expect(url.startsWith("https://wa.me/?text=")).toBe(true)
    const text = new URL(url).searchParams.get("text")
    expect(text).toBe(referralWhatsappMessage("https://conexory.com/register?ref=ana-gomez"))
    expect(text).toContain("/register?ref=ana-gomez")
  })
})

describe("shouldShowReferralPrompt", () => {
  const eligible = { firstPropertyShared: true, referralPromptDismissed: false, agentSlug: "ana-gomez" }

  test("shows once the first property has been shared", () => {
    expect(shouldShowReferralPrompt(eligible)).toBe(true)
  })

  test("hides before the first share", () => {
    expect(shouldShowReferralPrompt({ ...eligible, firstPropertyShared: false })).toBe(false)
  })

  test("never comes back after the agent closed it", () => {
    expect(shouldShowReferralPrompt({ ...eligible, referralPromptDismissed: true })).toBe(false)
  })

  test("stays hidden on reload once the stored onboarding has the dismissal", () => {
    const stored = parseOnboarding({ firstPropertyShared: true, referralPromptDismissed: true })
    expect(shouldShowReferralPrompt({ ...stored, agentSlug: "ana-gomez" })).toBe(false)
  })

  test("still shows on reload when the dismissal never got stored", () => {
    const stored = parseOnboarding({ firstPropertyShared: true })
    expect(shouldShowReferralPrompt({ ...stored, agentSlug: "ana-gomez" })).toBe(true)
  })

  test("hides without a slug to build the link", () => {
    expect(shouldShowReferralPrompt({ ...eligible, agentSlug: null })).toBe(false)
    expect(shouldShowReferralPrompt({ ...eligible, agentSlug: "" })).toBe(false)
  })
})

describe("shouldOfferReferralOnShare", () => {
  test("offers the card right after a share while it hasn't been closed", () => {
    expect(shouldOfferReferralOnShare({ referralPromptDismissed: false, agentSlug: "ana-gomez" })).toBe(true)
  })

  test("doesn't offer it once the agent closed it", () => {
    expect(shouldOfferReferralOnShare({ referralPromptDismissed: true, agentSlug: "ana-gomez" })).toBe(false)
  })

  test("doesn't offer it without a slug", () => {
    expect(shouldOfferReferralOnShare({ referralPromptDismissed: false, agentSlug: null })).toBe(false)
  })
})

describe("confirmDismissal", () => {
  test("confirms only when the server stored the dismissal", async () => {
    expect(await confirmDismissal(() => Promise.resolve({ ok: true }))).toBe(true)
  })

  test("keeps the card open when the server could not store it", async () => {
    expect(await confirmDismissal(() => Promise.resolve({ ok: false }))).toBe(false)
  })

  test("keeps the card open when the call is rejected", async () => {
    expect(await confirmDismissal(() => Promise.reject(new Error("network")))).toBe(false)
  })
})
