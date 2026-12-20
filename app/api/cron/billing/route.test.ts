import { afterAll, describe, test, expect, mock, beforeEach, spyOn } from "bun:test"
import * as email from "@/lib/email"
import * as lifecycle from "@/lib/lifecycle"
import * as mercadopago from "@/lib/mercadopago"
import * as subscription from "@/lib/subscription"

process.env.CRON_SECRET = "test-cron-secret"

type SubRow = Record<string, unknown>

const mockSubFindMany = mock((...args: [unknown]) => {
  void args
  return Promise.resolve<SubRow[]>([])
})
const mockSubUpdate = mock((...args: [unknown]) => {
  void args
  return Promise.resolve({})
})
const mockUserFindMany = mock((...args: [unknown]) => {
  void args
  return Promise.resolve<SubRow[]>([])
})
const mockUserUpdate = mock((...args: [unknown]) => {
  void args
  return Promise.resolve({})
})
type UserRow = {
  id: string
  subscription: { status: string; mpPreapprovalId: string | null } | null
}
const mockUserFindUnique = mock((...args: [unknown]) => {
  void args
  return Promise.resolve<UserRow | null>(null)
})
const mockPaymentEventUpsert = mock((...args: [unknown]) => {
  void args
  return Promise.resolve({})
})

mock.module("@/lib/prisma", () => ({
  prisma: {
    subscription: { findMany: mockSubFindMany, update: mockSubUpdate },
    user: { findMany: mockUserFindMany, update: mockUserUpdate, findUnique: mockUserFindUnique },
    paymentEvent: { upsert: mockPaymentEventUpsert },
  },
}))

type LivePreapproval = {
  id: string
  status: string
  externalReference: string | null
  payerEmail: string | null
  dateCreated: Date | null
}
const mockSearchLivePreapprovals = mock(() =>
  Promise.resolve<{ ok: boolean; results?: LivePreapproval[]; error?: string }>({ ok: true, results: [] }),
)
const mockCancelPreapproval = mock((...args: [string]) => {
  void args
  return Promise.resolve({ ok: true })
})
const mockConsoleError = spyOn(console, "error").mockImplementation(() => {})

const mockDowngradeToFree = mock((...args: [string]) => {
  void args
  return Promise.resolve(0)
})
const mockClaimLifecycleEmail = mock((...args: [string, string]) => {
  void args
  return Promise.resolve(true)
})
const mockSendTrialEnding = mock((...args: [unknown, unknown, unknown]) => {
  void args
  return Promise.resolve()
})
const mockSendTrialEnded = mock((...args: [unknown, unknown, unknown]) => {
  void args
  return Promise.resolve()
})

const mockSendRenewalReminder = mock((...args: [unknown, unknown, unknown, unknown]) => {
  void args
  return Promise.resolve()
})
const mockSendSubscriptionCancelled = mock((...args: [unknown, unknown]) => {
  void args
  return Promise.resolve()
})
// spyOn instead of mock.module for modules with their own test file: a module
// mock is process-wide and would leak into those tests when they run later.
const spies: { mockRestore: () => void }[] = [
  spyOn(mercadopago, "searchLivePreapprovals").mockImplementation(mockSearchLivePreapprovals),
  spyOn(mercadopago, "cancelPreapproval").mockImplementation(mockCancelPreapproval),
  spyOn(subscription, "downgradeToFree").mockImplementation(mockDowngradeToFree),
  spyOn(email, "sendRenewalReminder").mockImplementation(mockSendRenewalReminder),
  spyOn(email, "sendSubscriptionCancelled").mockImplementation(mockSendSubscriptionCancelled),
  spyOn(email, "sendTrialEnding").mockImplementation(mockSendTrialEnding),
  spyOn(email, "sendTrialEnded").mockImplementation(mockSendTrialEnded),
  spyOn(lifecycle, "claimLifecycleEmail").mockImplementation(mockClaimLifecycleEmail),
]
afterAll(() => spies.forEach((spy) => spy.mockRestore()))

const { GET } = await import("./route")

function authedRequest(): Request {
  return new Request("https://conexory.com/api/cron/billing", {
    headers: { authorization: "Bearer test-cron-secret" },
  })
}

beforeEach(() => {
  mockSubFindMany.mockImplementation(() => Promise.resolve([]))
  mockSubUpdate.mockClear()
  mockUserFindMany.mockImplementation(() => Promise.resolve([]))
  mockUserUpdate.mockClear()
  mockDowngradeToFree.mockClear()
  mockDowngradeToFree.mockImplementation(() => Promise.resolve(0))
  mockClaimLifecycleEmail.mockClear()
  mockClaimLifecycleEmail.mockImplementation(() => Promise.resolve(true))
  mockSendTrialEnding.mockClear()
  mockSendTrialEnding.mockImplementation(() => Promise.resolve())
  mockSendTrialEnded.mockClear()
  mockSendTrialEnded.mockImplementation(() => Promise.resolve())
  mockSendRenewalReminder.mockImplementation(() => Promise.resolve())
  mockSendRenewalReminder.mockClear()
  mockSendSubscriptionCancelled.mockImplementation(() => Promise.resolve())
  mockSendSubscriptionCancelled.mockClear()
  mockSearchLivePreapprovals.mockImplementation(() => Promise.resolve({ ok: true, results: [] }))
  mockSearchLivePreapprovals.mockClear()
  mockCancelPreapproval.mockImplementation(() => Promise.resolve({ ok: true }))
  mockCancelPreapproval.mockClear()
  mockUserFindUnique.mockImplementation(() => Promise.resolve(null))
  mockUserFindUnique.mockClear()
  mockPaymentEventUpsert.mockClear()
  mockConsoleError.mockClear()
})

describe("GET /api/cron/billing — auth", () => {
  test("returns 401 without a bearer token", async () => {
    const res = await GET(new Request("https://conexory.com/api/cron/billing"))
    expect(res.status).toBe(401)
  })

  test("returns 401 with the wrong token", async () => {
    const res = await GET(
      new Request("https://conexory.com/api/cron/billing", {
        headers: { authorization: "Bearer wrong" },
      })
    )
    expect(res.status).toBe(401)
  })

  test("returns 200 with a summary when authorized", async () => {
    const res = await GET(authedRequest())
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body).toMatchObject({
      ok: true,
      reminded: 0,
      downgraded: 0,
      canceled: 0,
      manualExpired: 0,
    })
  })
})

describe("sendReminders", () => {
  test("sends a reminder and stamps renewalReminderSentAt for a due subscription", async () => {
    mockSubFindMany.mockImplementation((args: unknown) => {
      const where = (args as { where: Record<string, unknown> }).where
      if (where.status === "active" && "renewalReminderSentAt" in where) {
        return Promise.resolve([
          {
            id: "sub-1",
            currentPeriodEnd: new Date(),
            mpPreapprovalId: "preapproval-42",
            user: { email: "a@b.com", name: "Ana" },
          },
        ])
      }
      return Promise.resolve([])
    })
    const res = await GET(authedRequest())
    const body = await res.json()
    expect(body.reminded).toBe(1)
    expect(mockSendRenewalReminder).toHaveBeenCalledWith("a@b.com", "Ana", expect.any(Date), true)
    expect(mockSubUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "sub-1" }, data: expect.objectContaining({ renewalReminderSentAt: expect.any(Date) }) })
    )
  })

  test("skips a row with no currentPeriodEnd without crashing", async () => {
    mockSubFindMany.mockImplementation((args: unknown) => {
      const where = (args as { where: Record<string, unknown> }).where
      if (where.status === "active" && "renewalReminderSentAt" in where) {
        return Promise.resolve([
          { id: "sub-1", currentPeriodEnd: null, mpPreapprovalId: null, user: { email: "a@b.com", name: "Ana" } },
        ])
      }
      return Promise.resolve([])
    })
    const res = await GET(authedRequest())
    const body = await res.json()
    expect(body.reminded).toBe(0)
    expect(mockSendRenewalReminder).not.toHaveBeenCalled()
  })

  test("still stamps renewalReminderSentAt even if the email send fails", async () => {
    mockSubFindMany.mockImplementation((args: unknown) => {
      const where = (args as { where: Record<string, unknown> }).where
      if (where.status === "active" && "renewalReminderSentAt" in where) {
        return Promise.resolve([
          { id: "sub-1", currentPeriodEnd: new Date(), mpPreapprovalId: null, user: { email: "a@b.com", name: "Ana" } },
        ])
      }
      return Promise.resolve([])
    })
    mockSendRenewalReminder.mockImplementation(() => Promise.reject(new Error("resend down")))
    const res = await GET(authedRequest())
    const body = await res.json()
    expect(body.reminded).toBe(1)
  })
})

describe("expireCanceled", () => {
  test("downgrades to free and marks the subscription cancelled", async () => {
    mockSubFindMany.mockImplementation((args: unknown) => {
      const where = (args as { where: Record<string, unknown> }).where
      if (where.status === "canceling") {
        return Promise.resolve([{ id: "sub-1", userId: "u1", user: { premiumUntil: null } }])
      }
      return Promise.resolve([])
    })
    const res = await GET(authedRequest())
    const body = await res.json()
    expect(body.canceled).toBe(1)
    expect(mockDowngradeToFree).toHaveBeenCalledWith("u1")
    expect(mockSubUpdate).toHaveBeenCalledWith({
      where: { id: "sub-1" },
      data: { status: "cancelled", endedAt: expect.any(Date) },
    })
  })
})

describe("downgradeExpired", () => {
  test("downgrades, marks expired, and emails the user", async () => {
    mockSubFindMany.mockImplementation((args: unknown) => {
      const where = (args as { where: Record<string, unknown> }).where
      if (where.status === "past_due") {
        return Promise.resolve([{ id: "sub-1", userId: "u1", user: { email: "a@b.com", name: "Ana", premiumUntil: null } }])
      }
      return Promise.resolve([])
    })
    const res = await GET(authedRequest())
    const body = await res.json()
    expect(body.downgraded).toBe(1)
    expect(mockDowngradeToFree).toHaveBeenCalledWith("u1")
    expect(mockSubUpdate).toHaveBeenCalledWith({ where: { id: "sub-1" }, data: { status: "expired", endedAt: expect.any(Date) } })
    expect(mockSendSubscriptionCancelled).toHaveBeenCalledWith("a@b.com", "Ana")
  })

  test("still downgrades even if the cancellation email fails", async () => {
    mockSubFindMany.mockImplementation((args: unknown) => {
      const where = (args as { where: Record<string, unknown> }).where
      if (where.status === "past_due") {
        return Promise.resolve([{ id: "sub-1", userId: "u1", user: { email: "a@b.com", name: "Ana", premiumUntil: null } }])
      }
      return Promise.resolve([])
    })
    mockSendSubscriptionCancelled.mockImplementation(() => Promise.reject(new Error("resend down")))
    const res = await GET(authedRequest())
    const body = await res.json()
    expect(body.downgraded).toBe(1)
  })
})

describe("expireManualPro", () => {
  test("only clears premiumUntil when a real subscription is still active", async () => {
    mockUserFindMany.mockImplementation(() =>
      Promise.resolve([{ id: "u1", email: "a@b.com", name: "Ana", subscription: { status: "active" } }])
    )
    const res = await GET(authedRequest())
    const body = await res.json()
    expect(body.manualExpired).toBe(1)
    expect(mockDowngradeToFree).not.toHaveBeenCalled()
    expect(mockUserUpdate).toHaveBeenCalledWith({ where: { id: "u1" }, data: { premiumUntil: null } })
  })

  test("clears premiumUntil for a canceling subscription too", async () => {
    mockUserFindMany.mockImplementation(() =>
      Promise.resolve([{ id: "u1", email: "a@b.com", name: "Ana", subscription: { status: "canceling" } }])
    )
    const res = await GET(authedRequest())
    const body = await res.json()
    expect(body.manualExpired).toBe(1)
    expect(mockDowngradeToFree).not.toHaveBeenCalled()
  })

  test("downgrades to free when there's no real subscription backing it", async () => {
    mockUserFindMany.mockImplementation(() =>
      Promise.resolve([{ id: "u1", email: "a@b.com", name: "Ana", subscription: null }]),
    )
    const res = await GET(authedRequest())
    const body = await res.json()
    expect(body.manualExpired).toBe(1)
    expect(mockDowngradeToFree).toHaveBeenCalledWith("u1")
    expect(mockUserUpdate).toHaveBeenCalledWith({ where: { id: "u1" }, data: { premiumUntil: null } })
  })
})

describe("trial users", () => {
  const DAY = 24 * 60 * 60 * 1000

  function trialReminderQuery(args: unknown): boolean {
    return "lifecycleEmails" in (args as { where: Record<string, unknown> }).where
  }

  test("asks only for Pro users with a trial ending within 5 days, not paying, not yet reminded", async () => {
    await GET(authedRequest())
    const call = mockUserFindMany.mock.calls.find(([args]) => trialReminderQuery(args))
    const where = (call?.[0] as { where: Record<string, unknown> }).where
    expect(where).toMatchObject({
      isPremium: true,
      NOT: { subscription: { is: { status: { in: ["active", "canceling"] } } } },
      lifecycleEmails: { none: { kind: "trial_ending" } },
    })
    const { gt, lte } = where.premiumUntil as { gt: Date; lte: Date }
    expect(Math.round((lte.getTime() - gt.getTime()) / DAY)).toBe(5)
  })

  test("sends the trial-ending email once, claimed in lifecycle_emails", async () => {
    const endsAt = new Date(Date.now() + 4 * DAY)
    mockUserFindMany.mockImplementation((args: unknown) =>
      Promise.resolve(
        trialReminderQuery(args) ? [{ id: "u1", email: "a@b.com", name: "Ana", premiumUntil: endsAt }] : [],
      ),
    )
    const body = await (await GET(authedRequest())).json()
    expect(mockClaimLifecycleEmail).toHaveBeenCalledWith("u1", "trial_ending")
    expect(mockSendTrialEnding).toHaveBeenCalledWith("a@b.com", "Ana", endsAt)
    expect(body.trialReminded).toBe(1)
  })

  test("doesn't send the trial-ending email when another run already claimed it", async () => {
    mockUserFindMany.mockImplementation((args: unknown) =>
      Promise.resolve(
        trialReminderQuery(args)
          ? [{ id: "u1", email: "a@b.com", name: "Ana", premiumUntil: new Date(Date.now() + DAY) }]
          : [],
      ),
    )
    mockClaimLifecycleEmail.mockImplementation(() => Promise.resolve(false))
    const body = await (await GET(authedRequest())).json()
    expect(mockSendTrialEnding).not.toHaveBeenCalled()
    expect(body.trialReminded).toBe(0)
  })

  test("emails how many properties were unpublished when the trial ends", async () => {
    mockUserFindMany.mockImplementation((args: unknown) =>
      Promise.resolve(
        trialReminderQuery(args) ? [] : [{ id: "u1", email: "a@b.com", name: "Ana", subscription: null }],
      ),
    )
    mockDowngradeToFree.mockImplementation(() => Promise.resolve(4))
    const body = await (await GET(authedRequest())).json()
    expect(mockClaimLifecycleEmail).toHaveBeenCalledWith("u1", "trial_ended")
    expect(mockSendTrialEnded).toHaveBeenCalledWith("a@b.com", "Ana", 4)
    expect(body.trialEndedNotified).toBe(1)
  })

  test("doesn't send the trial-ended email twice", async () => {
    mockUserFindMany.mockImplementation((args: unknown) =>
      Promise.resolve(
        trialReminderQuery(args) ? [] : [{ id: "u1", email: "a@b.com", name: "Ana", subscription: null }],
      ),
    )
    mockClaimLifecycleEmail.mockImplementation(() => Promise.resolve(false))
    const body = await (await GET(authedRequest())).json()
    expect(mockDowngradeToFree).toHaveBeenCalledWith("u1")
    expect(mockSendTrialEnded).not.toHaveBeenCalled()
    expect(body.trialEndedNotified).toBe(0)
  })

  test("doesn't send the trial-ended email to a user whose subscription keeps them Pro", async () => {
    mockUserFindMany.mockImplementation((args: unknown) =>
      Promise.resolve(
        trialReminderQuery(args)
          ? []
          : [{ id: "u1", email: "a@b.com", name: "Ana", subscription: { status: "active" } }],
      ),
    )
    await GET(authedRequest())
    expect(mockClaimLifecycleEmail).not.toHaveBeenCalled()
    expect(mockSendTrialEnded).not.toHaveBeenCalled()
  })

  test("a declined subscription doesn't cut a running trial short", async () => {
    mockSubFindMany.mockImplementation((args: unknown) => {
      const where = (args as { where: Record<string, unknown> }).where
      if (where.status === "past_due") {
        return Promise.resolve([
          {
            id: "sub-1",
            userId: "u1",
            user: { email: "a@b.com", name: "Ana", premiumUntil: new Date(Date.now() + 10 * DAY) },
          },
        ])
      }
      return Promise.resolve([])
    })
    const body = await (await GET(authedRequest())).json()
    expect(mockDowngradeToFree).not.toHaveBeenCalled()
    expect(mockSubUpdate).toHaveBeenCalledWith({ where: { id: "sub-1" }, data: { status: "expired", endedAt: expect.any(Date) } })
    expect(mockSendSubscriptionCancelled).not.toHaveBeenCalled()
    expect(body.downgraded).toBe(0)
  })

  test("a cancelled subscription doesn't cut a running trial short", async () => {
    mockSubFindMany.mockImplementation((args: unknown) => {
      const where = (args as { where: Record<string, unknown> }).where
      if (where.status === "canceling") {
        return Promise.resolve([
          { id: "sub-1", userId: "u1", user: { premiumUntil: new Date(Date.now() + 10 * DAY) } },
        ])
      }
      return Promise.resolve([])
    })
    await GET(authedRequest())
    expect(mockDowngradeToFree).not.toHaveBeenCalled()
    expect(mockSubUpdate).toHaveBeenCalledWith({
      where: { id: "sub-1" },
      data: { status: "cancelled", endedAt: expect.any(Date) },
    })
  })
})

describe("cancelOrphanSubscriptions", () => {
  const orphanRef = "pro-ghost-user-1700000000"

  function livePreapproval(overrides: Partial<LivePreapproval> = {}): LivePreapproval {
    return {
      id: "pa-orphan",
      status: "authorized",
      externalReference: orphanRef,
      payerEmail: "lucho@example.com",
      dateCreated: new Date(Date.now() - 40 * 86_400_000),
      ...overrides,
    }
  }

  test("cancels a preapproval whose user was deleted from the database", async () => {
    mockSearchLivePreapprovals.mockImplementation(() =>
      Promise.resolve({ ok: true, results: [livePreapproval()] }),
    )
    mockUserFindUnique.mockImplementation(() => Promise.resolve(null))

    const res = await GET(authedRequest())
    const body = await res.json()

    expect(mockCancelPreapproval).toHaveBeenCalledWith("pa-orphan")
    expect(body.orphansCanceled).toBe(1)
    expect(mockPaymentEventUpsert).toHaveBeenCalledTimes(1)
  })

  test("cancels a preapproval whose local subscription is already cancelled", async () => {
    mockSearchLivePreapprovals.mockImplementation(() =>
      Promise.resolve({ ok: true, results: [livePreapproval()] }),
    )
    mockUserFindUnique.mockImplementation(() =>
      Promise.resolve({ id: "ghost-user", subscription: { status: "cancelled", mpPreapprovalId: "pa-orphan" } }),
    )

    await GET(authedRequest())
    expect(mockCancelPreapproval).toHaveBeenCalledWith("pa-orphan")
  })

  test("leaves an active subscriber's own preapproval alone", async () => {
    mockSearchLivePreapprovals.mockImplementation(() =>
      Promise.resolve({ ok: true, results: [livePreapproval()] }),
    )
    mockUserFindUnique.mockImplementation(() =>
      Promise.resolve({ id: "ghost-user", subscription: { status: "active", mpPreapprovalId: "pa-orphan" } }),
    )

    await GET(authedRequest())
    expect(mockCancelPreapproval).not.toHaveBeenCalled()
  })

  test("leaves a preapproval whose reference we did not mint alone", async () => {
    mockSearchLivePreapprovals.mockImplementation(() =>
      Promise.resolve({ ok: true, results: [livePreapproval({ externalReference: "someone-elses-ref" })] }),
    )

    await GET(authedRequest())
    expect(mockCancelPreapproval).not.toHaveBeenCalled()
    expect(mockUserFindUnique).not.toHaveBeenCalled()
  })

  test("does not cancel anything when the Mercado Pago search fails", async () => {
    mockSearchLivePreapprovals.mockImplementation(() =>
      Promise.resolve({ ok: false, error: "http_500" }),
    )

    await GET(authedRequest())
    expect(mockCancelPreapproval).not.toHaveBeenCalled()
    expect(mockConsoleError).toHaveBeenCalled()
  })

  test("aborts the sweep instead of cancelling when the database errors out", async () => {
    mockSearchLivePreapprovals.mockImplementation(() =>
      Promise.resolve({
        ok: true,
        results: [livePreapproval(), livePreapproval({ id: "pa-orphan-2" })],
      }),
    )
    mockUserFindUnique.mockImplementation(() => Promise.reject(new Error("db down")))

    const res = await GET(authedRequest())
    const body = await res.json()

    expect(mockCancelPreapproval).not.toHaveBeenCalled()
    expect(body.orphansCanceled).toBe(0)
    expect(mockConsoleError).toHaveBeenCalled()
  })

  test("aborts instead of mass-cancelling when too many candidates show up at once", async () => {
    const many = Array.from({ length: 11 }, (_, i) => livePreapproval({ id: `pa-${i}` }))
    mockSearchLivePreapprovals.mockImplementation(() => Promise.resolve({ ok: true, results: many }))
    mockUserFindUnique.mockImplementation(() => Promise.resolve(null))

    const res = await GET(authedRequest())
    const body = await res.json()

    expect(mockCancelPreapproval).not.toHaveBeenCalled()
    expect(body.orphansCanceled).toBe(0)
    expect(mockConsoleError).toHaveBeenCalled()
  })

  test("does not count a cancellation Mercado Pago refused", async () => {
    mockSearchLivePreapprovals.mockImplementation(() =>
      Promise.resolve({ ok: true, results: [livePreapproval()] }),
    )
    mockUserFindUnique.mockImplementation(() => Promise.resolve(null))
    mockCancelPreapproval.mockImplementation(() => Promise.resolve({ ok: false, error: "http_500" }))

    const res = await GET(authedRequest())
    const body = await res.json()

    expect(body.orphansCanceled).toBe(0)
    expect(mockPaymentEventUpsert.mock.calls[0][0]).toMatchObject({
      create: { status: "cancel_failed" },
    })
  })
})
