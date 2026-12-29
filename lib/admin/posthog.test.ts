import { afterAll, beforeEach, describe, expect, mock, spyOn, test } from "bun:test"
import * as nextCache from "next/cache"
import * as reportErrorModule from "@/lib/report-error"

const reportError = spyOn(reportErrorModule, "reportError").mockImplementation(() => Promise.resolve())
const cache = spyOn(nextCache, "unstable_cache").mockImplementation(((query: unknown) => query) as never)
const fetchSpy = spyOn(globalThis, "fetch")
const saved = { key: process.env.POSTHOG_QUERY_KEY, project: process.env.POSTHOG_PROJECT_ID }

const { describeException, getErrorGroups, getMonthlyTraffic, getTopPages, getTrafficSources, hasPostHogQueries } =
  await import("./posthog")

function respond(results: unknown[][], status = 200) {
  fetchSpy.mockImplementation(mock(() => Promise.resolve(Response.json({ results }, { status }))) as never)
}

beforeEach(() => {
  process.env.POSTHOG_QUERY_KEY = "test-key"
  process.env.POSTHOG_PROJECT_ID = "42"
  fetchSpy.mockClear()
  reportError.mockClear()
})

afterAll(() => {
  reportError.mockRestore()
  cache.mockRestore()
  fetchSpy.mockRestore()
  for (const [name, value] of [["POSTHOG_QUERY_KEY", saved.key], ["POSTHOG_PROJECT_ID", saved.project]] as const) {
    if (value === undefined) delete process.env[name]
    else process.env[name] = value
  }
})

describe("PostHog queries", () => {
  test("does nothing without credentials", async () => {
    process.env.POSTHOG_QUERY_KEY = ""
    expect(hasPostHogQueries()).toBe(false)
    expect(await getTopPages()).toBeNull()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  test("asks for production events with the key in the header", async () => {
    respond([["2026-12", 30, "4"]])
    expect(await getMonthlyTraffic()).toEqual([{ month: "2026-12", landingVisits: 30, signupClicks: 4 }])
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit]
    expect(url).toBe("https://us.posthog.com/api/projects/42/query/")
    expect(init.headers).toMatchObject({ Authorization: "Bearer test-key" })
    expect(String(init.body)).toContain("environment = 'production'")
  })

  test("reads pages and sources", async () => {
    respond([["/", 12]])
    expect(await getTopPages()).toEqual([{ name: "/", count: 12 }])
    expect(await getTrafficSources()).toEqual([{ name: "/", count: 12 }])
  })

  test("reads error groups", async () => {
    respond([['[{"type":"TypeError","value":"x is undefined"}]', 3, 1798545600]])
    expect(await getErrorGroups()).toEqual([
      { type: "TypeError", message: "x is undefined", count: 3, lastSeen: "2026-12-29T12:00:00.000Z" },
    ])
  })

  test("a failure is reported and leaves the section without data", async () => {
    respond([], 500)
    expect(await getErrorGroups()).toBeNull()
    expect(reportError).toHaveBeenCalledTimes(1)
  })

  test("describes exceptions it can't read", () => {
    expect(describeException("not json")).toEqual({ type: "Error", message: "Sin mensaje" })
    expect(describeException([{ type: null, value: "boom" }])).toEqual({ type: "Error", message: "boom" })
  })
})
