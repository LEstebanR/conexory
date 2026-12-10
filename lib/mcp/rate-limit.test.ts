import { describe, expect, mock, test } from "bun:test"
import type { Db } from "@/lib/services/types"
import { consumeMcpRequest, MCP_RATE_LIMIT, rateLimitedResponse } from "./rate-limit"

function dbReturning(row: { count: number; windowStart: Date } | undefined) {
  const queryRaw = mock((...args: unknown[]) => {
    void args
    return Promise.resolve(row ? [row] : [])
  })
  return { db: { $queryRaw: queryRaw } as unknown as Db, queryRaw }
}

const now = new Date("2026-12-10T12:00:30Z")

describe("consumeMcpRequest", () => {
  test("allows calls up to the limit", async () => {
    const { db, queryRaw } = dbReturning({ count: MCP_RATE_LIMIT.requests, windowStart: now })

    expect(await consumeMcpRequest("u1", "claude", now, db)).toEqual({ allowed: true })
    const values = queryRaw.mock.calls[0].slice(1)
    expect(values).toContain("u1")
    expect(values).toContain("claude")
  })

  test("blocks the call past the limit until the window ends", async () => {
    const { db } = dbReturning({
      count: MCP_RATE_LIMIT.requests + 1,
      windowStart: new Date("2026-12-10T12:00:00Z"),
    })

    expect(await consumeMcpRequest("u1", "claude", now, db)).toEqual({
      allowed: false,
      retryAfterSeconds: MCP_RATE_LIMIT.windowSeconds - 30,
    })
  })

  test("never asks to wait less than a second", async () => {
    const { db } = dbReturning({
      count: MCP_RATE_LIMIT.requests + 1,
      windowStart: new Date(now.getTime() - MCP_RATE_LIMIT.windowSeconds * 1000 + 10),
    })

    expect(await consumeMcpRequest("u1", "claude", now, db)).toEqual({ allowed: false, retryAfterSeconds: 1 })
  })

  test("allows the call if the upsert returns no row", async () => {
    const { db } = dbReturning(undefined)
    expect(await consumeMcpRequest("u1", "claude", now, db)).toEqual({ allowed: true })
  })
})

describe("rateLimitedResponse", () => {
  test("is a 429 with Retry-After and a Spanish JSON-RPC error", async () => {
    const res = rateLimitedResponse(12)

    expect(res.status).toBe(429)
    expect(res.headers.get("retry-after")).toBe("12")
    const body = await res.json()
    expect(body).toMatchObject({ jsonrpc: "2.0", id: null, error: { code: -32029 } })
    expect(body.error.message).toContain("Demasiadas solicitudes")
  })
})
