export type OnboardingState = {
  welcomeModalSeen: boolean
  dashboardTourCompleted: boolean
  // "Primeros pasos" progress — persisted on the create/share events (not derived
  // from current data) so deleting properties never re-shows the stepper.
  firstPropertyCreated: boolean
  firstPropertyShared: boolean
  // "No uso WhatsApp": closes the WhatsApp step and the property notice for
  // agents whose number can't take WhatsApp.
  whatsappDismissed: boolean
  // Closing the "Invita a un colega" card hides it for good.
  referralPromptDismissed: boolean
}

export type OnboardingFlag = keyof OnboardingState

export const DEFAULT_ONBOARDING: OnboardingState = {
  welcomeModalSeen: false,
  dashboardTourCompleted: false,
  firstPropertyCreated: false,
  firstPropertyShared: false,
  whatsappDismissed: false,
  referralPromptDismissed: false,
}

// Unknown keys (e.g. flags from removed features) are ignored.
export function parseOnboarding(value: unknown): OnboardingState {
  const result = { ...DEFAULT_ONBOARDING }
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const v = value as Record<string, unknown>
    for (const key of Object.keys(result) as OnboardingFlag[]) {
      if (typeof v[key] === "boolean") result[key] = v[key] as boolean
    }
  }
  return result
}

export type OnboardingStep = {
  n: number
  label: string
  href: string | null
  done: boolean
}

export type OnboardingProgress = {
  firstPropertyCreated: boolean
  firstPropertyShared: boolean
  // Derived with the same condition as the public WhatsApp button, not
  // persisted: removing the number or turning WhatsApp off brings the step back.
  hasWhatsapp: boolean
  whatsappDismissed: boolean
}

export function isWhatsappStepDone(progress: Pick<OnboardingProgress, "hasWhatsapp" | "whatsappDismissed">): boolean {
  return progress.hasWhatsapp || progress.whatsappDismissed
}

export function onboardingSteps(progress: OnboardingProgress, firstPropertyId: string | null): OnboardingStep[] {
  return [
    {
      n: 1,
      label: "Crear mi primera propiedad",
      href: "/dashboard/properties/new",
      done: progress.firstPropertyCreated,
    },
    {
      n: 2,
      label: "Compartir mi primera propiedad",
      href: firstPropertyId ? `/dashboard/properties/${firstPropertyId}` : null,
      done: progress.firstPropertyShared,
    },
    {
      n: 3,
      label: "Agregar mi WhatsApp",
      href: "/dashboard/settings#phone",
      done: isWhatsappStepDone(progress),
    },
  ]
}

export function isOnboardingComplete(progress: OnboardingProgress): boolean {
  return progress.firstPropertyCreated && progress.firstPropertyShared && isWhatsappStepDone(progress)
}
