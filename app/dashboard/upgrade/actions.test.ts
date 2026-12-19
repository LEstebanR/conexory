import { afterAll, describe, test, expect, mock, beforeEach, spyOn } from "bun:test"
import * as mercadopago from "@/lib/mercadopago"
import * as subscription from "@/lib/subscription"
import * as urls from "@/lib/urls"

type Session = { user: { id: string; email: string; isPremium: boolean } } | null

const mockGetSession = mock((...args: [unknown]) => {
  void args
  return Promise.resolve<Session>({ user: { id: "u1", email: "a@b.com", isPremium: false } })
})
mock.module("@/lib/auth", () => ({
  getSession: mockGetSession,
  auth: { api: {} },
}))

type StartSubscriptionResult = { ok: true } | { ok: false; reason: "preapproval_failed" }
const mockStartSubscription = mock((...args: [unknown]) => {
  void args
  return Promise.resolve<StartSubscriptionResult>({ ok: true })
})

// spyOn instead of mock.module for modules with their own test file: a module
// mock is process-wide and would leak into those tests when they run later.
const TRIAL = { endsAt: new Date("2026-12-30T00:00:00Z"), daysLeft: 11 }
const mockGetTrial = mock((...args: [string]) => {
  void args
  return Promise.resolve<typeof TRIAL | null>(TRIAL)
})

const spies: { mockRestore: () => void }[] = [
  spyOn(subscription, "startSubscription").mockImplementation(mockStartSubscription),
  spyOn(subscription, "getTrial").mockImplementation(mockGetTrial),
  spyOn(urls, "getAppUrl").mockImplementation(() => "https://conexory.com"),
]

mock.module("next/cache", () => ({
  revalidatePath: mock((...args: [unknown]) => void args),
}))

const mockSubscriptionFindUnique = mock(() =>
  Promise.resolve<{ mpPreapprovalId: string | null } | null>({ mpPreapprovalId: "preapproval-123" })
)
const mockSubscriptionUpdate = mock((...args: [unknown]) => {
  void args
  return Promise.resolve({})
})
mock.module("@/lib/prisma", () => ({
  prisma: { subscription: { findUnique: mockSubscriptionFindUnique, update: mockSubscriptionUpdate } },
}))

type UpdatePreapprovalCardResult = { ok: boolean; cardBrand?: string }
const mockUpdatePreapprovalCard = mock((...args: [string, string]) => {
  void args
  return Promise.resolve<UpdatePreapprovalCardResult>({ ok: true, cardBrand: "visa" })
})
type CardTokenDetails = { ok: boolean; cardLastFour?: string }
const mockGetCardToken = mock((...args: [string]) => {
  void args
  return Promise.resolve<CardTokenDetails>({ ok: true, cardLastFour: "1234" })
})
spies.push(
  spyOn(mercadopago, "updatePreapprovalCard").mockImplementation(mockUpdatePreapprovalCard),
  spyOn(mercadopago, "getCardToken").mockImplementation(mockGetCardToken),
)
afterAll(() => spies.forEach((spy) => spy.mockRestore()))

// next/headers is mocked globally in test-setup.ts.

const { subscribeAction, changeCardAction } = await import("./actions")

beforeEach(() => {
  mockGetSession.mockImplementation(() =>
    Promise.resolve({ user: { id: "u1", email: "a@b.com", isPremium: false } })
  )
  mockStartSubscription.mockClear()
  mockStartSubscription.mockImplementation(() => Promise.resolve({ ok: true }))
  mockGetTrial.mockClear()
  mockGetTrial.mockImplementation(() => Promise.resolve(TRIAL))
  mockSubscriptionFindUnique.mockClear()
  mockSubscriptionFindUnique.mockImplementation(() =>
    Promise.resolve({ mpPreapprovalId: "preapproval-123" })
  )
  mockUpdatePreapprovalCard.mockClear()
  mockUpdatePreapprovalCard.mockImplementation(() => Promise.resolve({ ok: true, cardBrand: "visa" }))
  mockGetCardToken.mockClear()
  mockGetCardToken.mockImplementation(() => Promise.resolve({ ok: true, cardLastFour: "1234" }))
  mockSubscriptionUpdate.mockClear()
})

describe("subscribeAction", () => {
  test("returns preapproval_failed when the card token is missing", async () => {
    expect(await subscribeAction("")).toEqual({ ok: false, reason: "preapproval_failed" })
    expect(mockStartSubscription).not.toHaveBeenCalled()
  })

  test("returns unauthenticated when there's no session", async () => {
    mockGetSession.mockImplementation(() => Promise.resolve(null))
    expect(await subscribeAction("card-token-123")).toEqual({ ok: false, reason: "unauthenticated" })
    expect(mockStartSubscription).not.toHaveBeenCalled()
  })

  test("returns already_premium when the user already pays an active subscription", async () => {
    mockGetSession.mockImplementation(() =>
      Promise.resolve({ user: { id: "u1", email: "a@b.com", isPremium: true } })
    )
    mockGetTrial.mockImplementation(() => Promise.resolve(null))
    expect(await subscribeAction("card-token-123")).toEqual({ ok: false, reason: "already_premium" })
    expect(mockGetTrial).toHaveBeenCalledWith("u1")
    expect(mockStartSubscription).not.toHaveBeenCalled()
  })

  // getTrial is null for a paying Pro whose charge failed (past_due, no
  // premiumUntil) and for permanent manual Pro (no premiumUntil either).
  test("returns already_premium for a past_due or permanent manual Pro user", async () => {
    mockGetSession.mockImplementation(() =>
      Promise.resolve({ user: { id: "u1", email: "a@b.com", isPremium: true } })
    )
    mockGetTrial.mockImplementation(() => Promise.resolve(null))
    expect(await subscribeAction("card-token-123")).toEqual({ ok: false, reason: "already_premium" })
    expect(mockStartSubscription).not.toHaveBeenCalled()
  })

  test("lets a Pro trial user without an active subscription subscribe", async () => {
    mockGetSession.mockImplementation(() =>
      Promise.resolve({ user: { id: "u1", email: "a@b.com", isPremium: true } })
    )
    expect(await subscribeAction("card-token-123")).toEqual({ ok: true })
    expect(mockStartSubscription).toHaveBeenCalledWith({
      userId: "u1",
      email: "a@b.com",
      backUrl: "https://conexory.com/dashboard?upgrade=processing",
      cardTokenId: "card-token-123",
    })
  })

  test("doesn't look up the subscription for a Free user", async () => {
    await subscribeAction("card-token-123")
    expect(mockGetTrial).not.toHaveBeenCalled()
  })

  test("starts the subscription with the tokenized card and returns ok", async () => {
    expect(await subscribeAction("card-token-123")).toEqual({ ok: true })
    expect(mockStartSubscription).toHaveBeenCalledWith({
      userId: "u1",
      email: "a@b.com",
      backUrl: "https://conexory.com/dashboard?upgrade=processing",
      cardTokenId: "card-token-123",
    })
  })

  test("returns preapproval_failed when Mercado Pago rejects the preapproval", async () => {
    mockStartSubscription.mockImplementation(() =>
      Promise.resolve({ ok: false, reason: "preapproval_failed" })
    )
    expect(await subscribeAction("card-token-123")).toEqual({
      ok: false,
      reason: "preapproval_failed",
    })
  })
})

describe("changeCardAction", () => {
  test("returns update_failed when the card token is missing", async () => {
    expect(await changeCardAction("")).toEqual({ ok: false, reason: "update_failed" })
    expect(mockUpdatePreapprovalCard).not.toHaveBeenCalled()
  })

  test("returns unauthenticated when there's no session", async () => {
    mockGetSession.mockImplementation(() => Promise.resolve(null))
    expect(await changeCardAction("card-token-123")).toEqual({ ok: false, reason: "unauthenticated" })
    expect(mockUpdatePreapprovalCard).not.toHaveBeenCalled()
  })

  test("returns no_subscription when the user has no stored preapproval id", async () => {
    mockSubscriptionFindUnique.mockImplementation(() => Promise.resolve({ mpPreapprovalId: null }))
    expect(await changeCardAction("card-token-123")).toEqual({ ok: false, reason: "no_subscription" })
    expect(mockUpdatePreapprovalCard).not.toHaveBeenCalled()
  })

  test("updates the card on the stored preapproval and returns ok", async () => {
    expect(await changeCardAction("card-token-123")).toEqual({ ok: true })
    expect(mockUpdatePreapprovalCard).toHaveBeenCalledWith("preapproval-123", "card-token-123")
  })

  test("stores the brand from the update response and the last four digits from the token lookup", async () => {
    await changeCardAction("card-token-123")
    expect(mockSubscriptionUpdate).toHaveBeenCalledWith({
      where: { userId: "u1" },
      data: { cardBrand: "visa", cardLastFour: "1234" },
    })
  })

  test("returns update_failed and reports it when Mercado Pago rejects the update", async () => {
    const consoleError = spyOn(console, "error").mockImplementation(() => {})
    mockUpdatePreapprovalCard.mockImplementation(() => Promise.resolve({ ok: false, error: "http_400" }))
    try {
      expect(await changeCardAction("card-token-123")).toEqual({ ok: false, reason: "update_failed" })
      expect(consoleError).toHaveBeenCalledWith("Card update failed on Mercado Pago", {
        userId: expect.any(String),
        preapprovalId: "preapproval-123",
        error: "http_400",
      })
    } finally {
      consoleError.mockRestore()
    }
  })
})
