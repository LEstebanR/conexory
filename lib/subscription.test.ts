import { mockRevalidateTag } from "@/test-setup"
import { afterAll, describe, test, expect, mock, spyOn } from "bun:test"
import * as analytics from "@/lib/analytics"
import * as mercadopago from "@/lib/mercadopago"

const mockUserUpdate = mock(
  (...args: [{ where: { id: string }; data: { isPremium: boolean } }]) => {
    void args
    return Promise.resolve({})
  }
)
const mockUserUpdateMany = mock(
  (...args: [{ where: { id: string; isPremium: boolean }; data: { isPremium: boolean } }]) => {
    void args
    return Promise.resolve({ count: 1 })
  }
)
type UserRow = {
  isPremium?: boolean
  premiumUntil: Date | null
  subscription?: { status: string } | null
}
const mockUserFindUnique = mock((...args: [unknown]) => {
  void args
  return Promise.resolve<UserRow | null>({ premiumUntil: null })
})
const mockPropertyFindMany = mock(() => Promise.resolve<{ id: string }[]>([]))
const mockPropertyUpdateMany = mock(
  (...args: [{ where: { id: { in: string[] } }; data: { published: boolean } }]) => {
    void args
    return Promise.resolve({ count: 0 })
  }
)
const mockSubscriptionUpsert = mock(
  (
    ...args: [
      {
        where: { userId: string }
        create: Record<string, unknown>
        update: Record<string, unknown>
      },
    ]
  ) => {
    void args
    return Promise.resolve({})
  }
)

const mockSubscriptionFindUnique = mock((...args: [unknown]) => {
  void args
  return Promise.resolve<{ mpPreapprovalId?: string | null; status?: string } | null>(null)
})
const mockPaymentEventUpsert = mock((...args: [unknown]) => {
  void args
  return Promise.resolve({})
})

// spyOn instead of mock.module: a module mock is process-wide and would hand
// this fake to lib/analytics.test.ts if it runs later.
const mockTrackEvent = spyOn(analytics, "trackEvent").mockImplementation(() => Promise.resolve())
afterAll(() => mockTrackEvent.mockRestore())

mock.module("@/lib/prisma", () => ({
  prisma: {
    user: { update: mockUserUpdate, updateMany: mockUserUpdateMany, findUnique: mockUserFindUnique },
    property: { findMany: mockPropertyFindMany, updateMany: mockPropertyUpdateMany },
    subscription: { upsert: mockSubscriptionUpsert, findUnique: mockSubscriptionFindUnique },
    paymentEvent: { upsert: mockPaymentEventUpsert },
  },
}))

type CreatePreapprovalResult = {
  ok: boolean
  preapprovalId?: string
  status?: string
  cardBrand?: string
}
const mockCreatePreapproval = mock(
  (...args: [{ userId: string; email: string; backUrl: string; cardTokenId: string }]) => {
    void args
    return Promise.resolve<CreatePreapprovalResult>({
      ok: true,
      preapprovalId: "preapproval-123",
      status: "in_process",
      cardBrand: "visa",
    })
  }
)

type CardTokenDetails = { ok: boolean; cardLastFour?: string }
const mockGetCardToken = mock((...args: [string]) => {
  void args
  return Promise.resolve<CardTokenDetails>({ ok: true, cardLastFour: "1234" })
})

const mockCancelPreapproval = mock((...args: [string]) => {
  void args
  return Promise.resolve({ ok: true })
})

// spyOn instead of mock.module: a module mock is process-wide and would leak
// into lib/mercadopago.test.ts when it runs later.
const mercadoPagoSpies: { mockRestore: () => void }[] = [
  spyOn(mercadopago, "createPreapproval").mockImplementation(mockCreatePreapproval),
  spyOn(mercadopago, "getCardToken").mockImplementation(mockGetCardToken),
  spyOn(mercadopago, "cancelPreapproval").mockImplementation(mockCancelPreapproval),
]
afterAll(() => mercadoPagoSpies.forEach((spy) => spy.mockRestore()))

const { downgradeToFree, startSubscription, trialFrom, getTrial, isActiveSubscriptionStatus, isTrialEndingSoon, TRIAL_REMINDER_DAYS } =
  await import("./subscription")

const DAY = 24 * 60 * 60 * 1000

describe("isActiveSubscriptionStatus", () => {
  test("counts active and canceling as a subscription the user already pays", () => {
    expect(isActiveSubscriptionStatus("active")).toBe(true)
    expect(isActiveSubscriptionStatus("canceling")).toBe(true)
  })

  test("doesn't count missing, unpaid or ended subscriptions", () => {
    for (const status of [null, undefined, "incomplete", "past_due", "cancelled", "expired"]) {
      expect(isActiveSubscriptionStatus(status)).toBe(false)
    }
  })
})

describe("trialFrom", () => {
  const now = new Date("2026-12-10T12:00:00Z")

  test("returns the end date and the days left, rounded up", () => {
    const endsAt = new Date(now.getTime() + 4.5 * DAY)
    expect(trialFrom({ isPremium: true, premiumUntil: endsAt, subscription: null }, now)).toEqual({
      endsAt,
      daysLeft: 5,
    })
  })

  test("counts a trial ending later today as 1 day left", () => {
    const endsAt = new Date(now.getTime() + 60 * 60 * 1000)
    expect(trialFrom({ isPremium: true, premiumUntil: endsAt, subscription: null }, now)?.daysLeft).toBe(1)
  })

  test("is a trial when the subscription isn't paying (e.g. declined or ended)", () => {
    const endsAt = new Date(now.getTime() + 10 * DAY)
    for (const status of ["incomplete", "past_due", "cancelled", "expired"]) {
      expect(trialFrom({ isPremium: true, premiumUntil: endsAt, subscription: { status } }, now)).not.toBeNull()
    }
  })

  test("isn't a trial once the user pays an active subscription", () => {
    const endsAt = new Date(now.getTime() + 10 * DAY)
    expect(trialFrom({ isPremium: true, premiumUntil: endsAt, subscription: { status: "active" } }, now)).toBeNull()
    expect(trialFrom({ isPremium: true, premiumUntil: endsAt, subscription: { status: "canceling" } }, now)).toBeNull()
  })

  test("isn't a trial for a paying Pro whose subscription is past_due", () => {
    expect(trialFrom({ isPremium: true, premiumUntil: null, subscription: { status: "past_due" } }, now)).toBeNull()
  })

  test("isn't a trial without a future premiumUntil or without Pro", () => {
    expect(trialFrom({ isPremium: true, premiumUntil: null, subscription: null }, now)).toBeNull()
    expect(trialFrom({ isPremium: true, premiumUntil: new Date(now.getTime() - DAY), subscription: null }, now)).toBeNull()
    expect(trialFrom({ isPremium: false, premiumUntil: new Date(now.getTime() + DAY), subscription: null }, now)).toBeNull()
  })
})

describe("isTrialEndingSoon", () => {
  const endsAt = new Date("2026-12-20T00:00:00Z")

  test("is true within the last TRIAL_REMINDER_DAYS days", () => {
    expect(isTrialEndingSoon({ endsAt, daysLeft: TRIAL_REMINDER_DAYS })).toBe(true)
    expect(isTrialEndingSoon({ endsAt, daysLeft: 1 })).toBe(true)
  })

  test("is false earlier in the trial", () => {
    expect(isTrialEndingSoon({ endsAt, daysLeft: TRIAL_REMINDER_DAYS + 1 })).toBe(false)
    expect(isTrialEndingSoon({ endsAt, daysLeft: 25 })).toBe(false)
  })
})

describe("getTrial", () => {
  test("reads the user and returns their trial", async () => {
    const now = new Date("2026-12-10T12:00:00Z")
    const endsAt = new Date(now.getTime() + 3 * DAY)
    mockUserFindUnique.mockImplementationOnce(() =>
      Promise.resolve({ isPremium: true, premiumUntil: endsAt, subscription: null }),
    )
    expect(await getTrial("u1", now)).toEqual({ endsAt, daysLeft: 3 })
  })

  test("returns null when the user doesn't exist", async () => {
    mockUserFindUnique.mockImplementationOnce(() => Promise.resolve(null))
    expect(await getTrial("ghost")).toBeNull()
  })
})

describe("downgradeToFree", () => {
  test("clears isPremium", async () => {
    mockUserUpdate.mockClear()
    await downgradeToFree("u1")
    expect(mockUserUpdate).toHaveBeenCalledWith({
      where: { id: "u1" },
      data: { isPremium: false },
    })
  })

  test("does not deactivate properties when at or under the free limit", async () => {
    mockRevalidateTag.mockClear()
    mockPropertyFindMany.mockImplementation(() =>
      Promise.resolve([{ id: "p1" }, { id: "p2" }, { id: "p3" }])
    )
    mockPropertyUpdateMany.mockClear()
    expect(await downgradeToFree("u1")).toBe(0)
    expect(mockPropertyUpdateMany).not.toHaveBeenCalled()
    expect(mockRevalidateTag).not.toHaveBeenCalled()
  })

  test("deactivates properties beyond the free limit, keeping the most recent", async () => {
    mockRevalidateTag.mockClear()
    mockPropertyFindMany.mockImplementation(() =>
      Promise.resolve([{ id: "newest" }, { id: "p2" }, { id: "p3" }, { id: "oldest1" }, { id: "oldest2" }])
    )
    mockPropertyUpdateMany.mockClear()
    expect(await downgradeToFree("u1")).toBe(2)
    expect(mockPropertyUpdateMany).toHaveBeenCalledWith({
      where: { id: { in: ["oldest1", "oldest2"] } },
      data: { published: false },
    })
    expect(mockRevalidateTag).toHaveBeenCalledWith("public-listings", { expire: 0 })
    mockPropertyFindMany.mockImplementation(() => Promise.resolve([]))
  })
})

describe("startSubscription", () => {
  const input = {
    userId: "u1",
    email: "a@b.com",
    backUrl: "https://conexory.com/dashboard",
    cardTokenId: "card-token-123",
  }

  test("returns preapproval_failed and reports it when Mercado Pago rejects the request", async () => {
    const consoleError = spyOn(console, "error").mockImplementation(() => {})
    mockCreatePreapproval.mockImplementation(() => Promise.resolve({ ok: false, error: "http_400" }))
    const result = await startSubscription(input)
    expect(result).toEqual({ ok: false, reason: "preapproval_failed" })
    expect(consoleError).toHaveBeenCalledWith("Subscription checkout failed: preapproval not created", {
      userId: "u1",
      error: "http_400",
    })
    consoleError.mockRestore()
    mockCreatePreapproval.mockImplementation(() =>
      Promise.resolve({
        ok: true,
        preapprovalId: "preapproval-123",
        status: "in_process",
        cardBrand: "visa",
      })
    )
  })

  test("persists the preapproval as incomplete when Mercado Pago hasn't authorized it yet", async () => {
    mockSubscriptionUpsert.mockClear()
    mockUserUpdateMany.mockClear()
    mockTrackEvent.mockClear()
    await startSubscription(input)
    expect(mockSubscriptionUpsert).toHaveBeenCalledTimes(1)
    const [call] = mockSubscriptionUpsert.mock.calls
    expect(call[0].where).toEqual({ userId: "u1" })
    expect(call[0].create).toMatchObject({
      userId: "u1",
      status: "incomplete",
      mpPreapprovalId: "preapproval-123",
    })
    expect(call[0].create).not.toHaveProperty("currentPeriodEnd", expect.any(Date))
    expect(mockUserUpdateMany).not.toHaveBeenCalled()
    expect(mockTrackEvent).not.toHaveBeenCalled()
  })

  test("returns ok on success", async () => {
    const result = await startSubscription(input)
    expect(result).toEqual({ ok: true })
  })

  test("cancels the previous preapproval when a user subscribes again", async () => {
    mockSubscriptionFindUnique.mockImplementationOnce(() =>
      Promise.resolve({ mpPreapprovalId: "old-preapproval" }),
    )
    mockCancelPreapproval.mockClear()
    mockPaymentEventUpsert.mockClear()

    const result = await startSubscription(input)

    expect(result).toEqual({ ok: true })
    expect(mockCancelPreapproval).toHaveBeenCalledWith("old-preapproval")
    expect(mockPaymentEventUpsert.mock.calls[0][0]).toMatchObject({
      create: { type: "orphan_subscription", status: "cancelled" },
    })
  })

  test("does not cancel anything when there is no previous preapproval", async () => {
    mockSubscriptionFindUnique.mockImplementationOnce(() => Promise.resolve(null))
    mockCancelPreapproval.mockClear()

    await startSubscription(input)

    expect(mockCancelPreapproval).not.toHaveBeenCalled()
  })

  test("does not cancel the preapproval Mercado Pago just returned", async () => {
    mockSubscriptionFindUnique.mockImplementationOnce(() =>
      Promise.resolve({ mpPreapprovalId: "preapproval-123" }),
    )
    mockCancelPreapproval.mockClear()

    await startSubscription(input)

    expect(mockCancelPreapproval).not.toHaveBeenCalled()
  })

  test("keeps the new subscription even if cancelling the old preapproval fails", async () => {
    mockSubscriptionFindUnique.mockImplementationOnce(() =>
      Promise.resolve({ mpPreapprovalId: "old-preapproval" }),
    )
    mockCancelPreapproval.mockImplementationOnce(() => Promise.resolve({ ok: false }))

    const result = await startSubscription(input)

    expect(result).toEqual({ ok: true })
  })

  test("activates isPremium optimistically when Mercado Pago authorizes the card immediately", async () => {
    mockCreatePreapproval.mockImplementationOnce(() =>
      Promise.resolve({ ok: true, preapprovalId: "preapproval-123", status: "authorized", cardBrand: "visa" })
    )
    mockSubscriptionUpsert.mockClear()
    mockUserUpdateMany.mockClear()
    mockTrackEvent.mockClear()
    const result = await startSubscription(input)
    expect(result).toEqual({ ok: true })
    expect(mockUserUpdateMany).toHaveBeenCalledWith({
      where: { id: "u1", isPremium: false },
      data: { isPremium: true },
    })
    expect(mockTrackEvent).toHaveBeenCalledWith("u1", "upgrade_completed", { source: "card" })
    const [call] = mockSubscriptionUpsert.mock.calls
    expect(call[0].create).toMatchObject({
      userId: "u1",
      status: "active",
      mpPreapprovalId: "preapproval-123",
      cardBrand: "visa",
      cardLastFour: "1234",
    })
    expect((call[0].create as { currentPeriodEnd: Date }).currentPeriodEnd).toBeInstanceOf(Date)
  })

  test("doesn't count an upgrade when the user was already Pro", async () => {
    mockCreatePreapproval.mockImplementationOnce(() =>
      Promise.resolve({ ok: true, preapprovalId: "preapproval-123", status: "authorized", cardBrand: "visa" })
    )
    mockUserUpdateMany.mockImplementationOnce(() => Promise.resolve({ count: 0 }))
    mockTrackEvent.mockClear()
    await startSubscription(input)
    expect(mockTrackEvent).not.toHaveBeenCalled()
  })

  test("counts a trial user paying as an upgrade from the trial", async () => {
    mockCreatePreapproval.mockImplementationOnce(() =>
      Promise.resolve({ ok: true, preapprovalId: "preapproval-123", status: "authorized", cardBrand: "visa" })
    )
    mockUserFindUnique.mockImplementationOnce(() =>
      Promise.resolve({ premiumUntil: new Date(Date.now() + 10 * DAY) }),
    )
    mockUserUpdateMany.mockImplementationOnce(() => Promise.resolve({ count: 0 }))
    mockTrackEvent.mockClear()
    const result = await startSubscription(input)
    expect(result).toEqual({ ok: true })
    expect(mockTrackEvent).toHaveBeenCalledWith("u1", "upgrade_completed", { source: "card", from_trial: true })
  })

  test("doesn't count a trial upgrade until Mercado Pago authorizes the card", async () => {
    mockUserFindUnique.mockImplementationOnce(() =>
      Promise.resolve({ premiumUntil: new Date(Date.now() + 10 * DAY) }),
    )
    mockTrackEvent.mockClear()
    await startSubscription(input)
    expect(mockTrackEvent).not.toHaveBeenCalled()
  })
})
