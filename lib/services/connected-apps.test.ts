import { beforeEach, describe, expect, mock, test } from "bun:test"
import { isGrantActive, listConnectedApps, revokeConnectedApp } from "./connected-apps"
import type { Db } from "./types"

type Where = Record<string, unknown>

const consentFindMany = mock((...args: [{ where: Where }]) => {
  void args
  return Promise.resolve<Record<string, unknown>[]>([])
})
const consentFindFirst = mock((...args: [{ where: Where }]) => {
  void args
  return Promise.resolve<Record<string, unknown> | null>(null)
})
const deleteMany = (model: string) =>
  mock((args: { where: Where }) => Promise.resolve({ model, where: args.where }))
const transaction = mock((ops: Promise<unknown>[]) => Promise.all(ops))

const db = {
  oauthConsent: { findMany: consentFindMany, findFirst: consentFindFirst, deleteMany: deleteMany("consent") },
  oauthRefreshToken: { deleteMany: deleteMany("refresh") },
  oauthAccessToken: { deleteMany: deleteMany("access") },
  mcpRateLimit: { deleteMany: deleteMany("rateLimit") },
  $transaction: transaction,
}
const fakeDb = db as unknown as Db

beforeEach(() => {
  for (const m of [consentFindMany, consentFindFirst, transaction]) m.mockClear()
  consentFindFirst.mockImplementation(() => Promise.resolve(null))
  for (const model of [db.oauthConsent, db.oauthRefreshToken, db.oauthAccessToken, db.mcpRateLimit]) {
    model.deleteMany.mockClear()
  }
})

describe("listConnectedApps", () => {
  test("lists the user's consents with the app's name and whether it can manage properties", async () => {
    const connectedAt = new Date("2026-12-01T10:00:00Z")
    consentFindMany.mockImplementationOnce(() =>
      Promise.resolve([
        { id: "c1", scopes: ["account:read"], createdAt: connectedAt, client: { name: "Claude", uri: "https://claude.ai" } },
        {
          id: "c3",
          scopes: ["account:read", "properties:write"],
          createdAt: connectedAt,
          client: { name: "ChatGPT", uri: null },
        },
        { id: "c2", scopes: [], createdAt: null, client: { name: null, uri: null } },
      ]),
    )

    expect(await listConnectedApps("u1", fakeDb)).toEqual([
      {
        id: "c1",
        name: "Claude",
        uri: "https://claude.ai",
        scopes: ["account:read"],
        canManageProperties: false,
        connectedAt,
      },
      {
        id: "c3",
        name: "ChatGPT",
        uri: null,
        scopes: ["account:read", "properties:write"],
        canManageProperties: true,
        connectedAt,
      },
      { id: "c2", name: "App sin nombre", uri: null, scopes: [], canManageProperties: false, connectedAt: null },
    ])
    expect(consentFindMany.mock.calls[0][0].where).toEqual({ userId: "u1" })
  })
})

describe("revokeConnectedApp", () => {
  test("refuses a consent that isn't the user's", async () => {
    const result = await revokeConnectedApp("u1", "someone-elses", fakeDb)

    expect(result).toEqual({ success: false, error: "No encontramos esa app conectada." })
    expect(consentFindFirst.mock.calls[0][0].where).toEqual({ id: "someone-elses", userId: "u1" })
    expect(transaction).not.toHaveBeenCalled()
  })

  test("deletes the consent and every token of that app for the user, in one transaction", async () => {
    consentFindFirst.mockImplementationOnce(() => Promise.resolve({ clientId: "claude" }))

    expect(await revokeConnectedApp("u1", "c1", fakeDb)).toEqual({ success: true })

    expect(transaction).toHaveBeenCalledTimes(1)
    const grant = { userId: "u1", clientId: "claude" }
    for (const model of [db.oauthConsent, db.oauthRefreshToken, db.oauthAccessToken, db.mcpRateLimit]) {
      expect(model.deleteMany).toHaveBeenCalledWith({ where: grant })
    }
  })
})

describe("isGrantActive", () => {
  const consentAt = new Date("2026-12-01T10:00:00.900Z")
  const consentSecond = Math.floor(consentAt.getTime() / 1000)

  test("is inactive without a client or without a consent", async () => {
    expect(await isGrantActive("u1", "", consentSecond, fakeDb)).toBe(false)
    expect(consentFindFirst).not.toHaveBeenCalled()
    expect(await isGrantActive("u1", "claude", consentSecond, fakeDb)).toBe(false)
    expect(consentFindFirst.mock.calls[0][0].where).toEqual({ userId: "u1", clientId: "claude" })
  })

  test("accepts tokens issued from the consent's second on", async () => {
    consentFindFirst.mockImplementation(() => Promise.resolve({ createdAt: consentAt }))
    expect(await isGrantActive("u1", "claude", consentSecond, fakeDb)).toBe(true)
    expect(await isGrantActive("u1", "claude", consentSecond + 3600, fakeDb)).toBe(true)
  })

  test("rejects a token from an earlier grant after the app was reconnected", async () => {
    consentFindFirst.mockImplementation(() => Promise.resolve({ createdAt: consentAt }))
    expect(await isGrantActive("u1", "claude", consentSecond - 1, fakeDb)).toBe(false)
  })

  test("only needs the consent when the token or consent carry no time", async () => {
    consentFindFirst.mockImplementation(() => Promise.resolve({ createdAt: null }))
    expect(await isGrantActive("u1", "claude", 1, fakeDb)).toBe(true)
    consentFindFirst.mockImplementation(() => Promise.resolve({ createdAt: consentAt }))
    expect(await isGrantActive("u1", "claude", undefined, fakeDb)).toBe(true)
  })
})
