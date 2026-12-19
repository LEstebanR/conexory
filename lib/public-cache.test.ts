import { afterEach, describe, expect, mock, spyOn, test } from "bun:test"
import { workAsyncStorage, type WorkStore } from "next/dist/server/app-render/work-async-storage.external"
import { setupIncrementalCache } from "@/lib/test-utils/incremental-cache"
import { cachePublicQuery, PublicQueryConnectionError, querySourceHash, resilientPublicQuery } from "./public-cache"

const NO_DELAY = { delaysMs: [0] }

function webSocketFailure() {
  return new ErrorEvent("error", { message: "Received network error or non-101 status code." })
}

describe("resilientPublicQuery", () => {
  test("retries a connection failure that outlasts the per-operation retry", async () => {
    const query = mock(async (slug: string) => slug)
    query.mockImplementationOnce(() => Promise.reject(webSocketFailure()))

    expect(await resilientPublicQuery(query, "public-property", NO_DELAY)("casa")).toBe("casa")
    expect(query).toHaveBeenCalledTimes(2)
  })

  test("wraps a persistent WebSocket failure in an error that names the query", async () => {
    const failure = webSocketFailure()
    const query = mock(() => Promise.reject(failure))

    const error = await resilientPublicQuery(query, "public-property", NO_DELAY)().catch((e) => e)

    expect(error).toBeInstanceOf(PublicQueryConnectionError)
    expect(error.message).toBe("[public-cache] public-property: database connection failed after retries")
    expect(error.cause).toBe(failure)
    expect(query).toHaveBeenCalledTimes(2)
  })

  test("rethrows any other error untouched and without retrying", async () => {
    const failure = new Error("column does not exist")
    const query = mock(() => Promise.reject(failure))

    expect(await resilientPublicQuery(query, "public-property", NO_DELAY)().catch((e) => e)).toBe(failure)
    expect(query).toHaveBeenCalledTimes(1)
  })
})

describe("cachePublicQuery during a background revalidation", () => {
  const incrementalCache = setupIncrementalCache()
  const consoleError = mock(() => {})
  const originalConsoleError = console.error

  afterEach(() => {
    mock.restore()
    console.error = originalConsoleError
    consoleError.mockClear()
  })

  function requestStore(): WorkStore {
    return {
      route: "/p/[slug]",
      incrementalCache: incrementalCache.current(),
      isStaticGeneration: false,
      isOnDemandRevalidate: false,
      isDraftMode: false,
      pendingRevalidates: {},
    } as unknown as WorkStore
  }

  test("keeps serving the stale value when the database is unreachable", async () => {
    const query = mock(async (slug: string) => ({ slug, title: "Casa en Laureles" }))
    const loadProperty = (slug: string) => query(slug)
    const getProperty = cachePublicQuery(loadProperty, "public-property-test", NO_DELAY)

    const start = performance.now()
    const clock = spyOn(performance, "now")
    clock.mockReturnValue(start)
    expect(await getProperty("casa")).toEqual({ slug: "casa", title: "Casa en Laureles" })

    clock.mockReturnValue(start + 2 * 24 * 60 * 60 * 1000)
    query.mockImplementation(() => Promise.reject(webSocketFailure()))
    console.error = consoleError

    const store = requestStore()
    const served = await workAsyncStorage.run(store, () => getProperty("casa"))
    const revalidated = await Promise.all(Object.values(store.pendingRevalidates ?? {}))

    expect(served).toEqual({ slug: "casa", title: "Casa en Laureles" })
    expect(revalidated).toEqual([{ slug: "casa", title: "Casa en Laureles" }])
    expect(consoleError).toHaveBeenCalledTimes(1)
    expect((consoleError.mock.calls[0] as unknown[])[1]).toBeInstanceOf(PublicQueryConnectionError)
    const logLine = String((consoleError.mock.calls[0] as unknown[])[0])
    expect(logLine).toContain(`public-property-test,${querySourceHash(loadProperty)}`)
    expect(logLine).not.toContain(loadProperty.toString())
  })
})

describe("querySourceHash", () => {
  test("is short, stable and changes with the query's source", () => {
    const query = async (slug: string) => slug
    const changed = async (slug: string) => slug.trim()

    expect(querySourceHash(query)).toMatch(/^[0-9a-f]{12}$/)
    expect(querySourceHash(query)).toBe(querySourceHash(query))
    expect(querySourceHash(changed)).not.toBe(querySourceHash(query))
  })
})
