import { describe, test, expect } from "bun:test"
import { parseOnboarding, DEFAULT_ONBOARDING, onboardingSteps, isOnboardingComplete } from "./onboarding"

describe("parseOnboarding", () => {
  test("returns all-false defaults for null/undefined", () => {
    expect(parseOnboarding(null)).toEqual(DEFAULT_ONBOARDING)
    expect(parseOnboarding(undefined)).toEqual(DEFAULT_ONBOARDING)
  })

  test("returns defaults for non-object input", () => {
    expect(parseOnboarding("not an object")).toEqual(DEFAULT_ONBOARDING)
    expect(parseOnboarding(42)).toEqual(DEFAULT_ONBOARDING)
  })

  test("returns defaults for an array (typeof array is 'object')", () => {
    expect(parseOnboarding([1, 2, 3])).toEqual(DEFAULT_ONBOARDING)
  })

  test("merges known boolean flags over the defaults", () => {
    expect(parseOnboarding({ welcomeModalSeen: true, dashboardTourCompleted: true })).toEqual({
      ...DEFAULT_ONBOARDING,
      welcomeModalSeen: true,
      dashboardTourCompleted: true,
    })
  })

  test("reads the WhatsApp dismissal", () => {
    expect(parseOnboarding({ whatsappDismissed: true }).whatsappDismissed).toBe(true)
  })

  test("ignores unknown keys", () => {
    expect(parseOnboarding({ notARealFlag: true })).toEqual(DEFAULT_ONBOARDING)
  })

  test("drops flags left over from the removed tours", () => {
    expect(
      parseOnboarding({ propertyTourCompleted: true, settingsTourCompleted: true }),
    ).toEqual(DEFAULT_ONBOARDING)
  })

  test("ignores non-boolean values for known keys", () => {
    expect(parseOnboarding({ welcomeModalSeen: "true" })).toEqual(DEFAULT_ONBOARDING)
    expect(parseOnboarding({ welcomeModalSeen: 1 })).toEqual(DEFAULT_ONBOARDING)
  })
})

const noProgress = { firstPropertyCreated: false, firstPropertyShared: false, hasWhatsapp: false, whatsappDismissed: false }

describe("onboardingSteps", () => {
  test("adds a WhatsApp step that links to the phone field in settings", () => {
    const steps = onboardingSteps(noProgress, null)
    expect(steps.map((s) => s.label)).toEqual([
      "Crear mi primera propiedad",
      "Compartir mi primera propiedad",
      "Agregar mi WhatsApp",
    ])
    expect(steps[2].href).toBe("/dashboard/settings#phone")
  })

  test("marks the WhatsApp step done only once WhatsApp is enabled", () => {
    expect(onboardingSteps(noProgress, null)[2].done).toBe(false)
    expect(onboardingSteps({ ...noProgress, hasWhatsapp: true }, null)[2].done).toBe(true)
  })

  test("closes the WhatsApp step when the agent dismisses it", () => {
    expect(onboardingSteps({ ...noProgress, whatsappDismissed: true }, null)[2].done).toBe(true)
  })

  test("links the share step to the first property once it exists", () => {
    expect(onboardingSteps(noProgress, null)[1].href).toBeNull()
    expect(onboardingSteps(noProgress, "p1")[1].href).toBe("/dashboard/properties/p1")
  })
})

describe("isOnboardingComplete", () => {
  test("requires WhatsApp besides creating and sharing a property", () => {
    const sharedWithoutWhatsapp = { ...noProgress, firstPropertyCreated: true, firstPropertyShared: true }
    expect(isOnboardingComplete(sharedWithoutWhatsapp)).toBe(false)
    expect(isOnboardingComplete({ ...sharedWithoutWhatsapp, hasWhatsapp: true })).toBe(true)
  })

  test("completes for an agent who said they don't use WhatsApp", () => {
    const shared = { ...noProgress, firstPropertyCreated: true, firstPropertyShared: true }
    expect(isOnboardingComplete({ ...shared, whatsappDismissed: true })).toBe(true)
  })
})
