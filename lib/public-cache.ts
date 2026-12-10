import { createHash } from "node:crypto"
import { revalidateTag, unstable_cache } from "next/cache"
import { isRetryableConnectionError, withConnectionRetry } from "@/lib/prisma-retry"

const PUBLIC_LISTINGS_TAG = "public-listings"

// Each Prisma operation already retries for ~1 s. A stale entry is revalidated
// after the response is sent, often while the Neon compute is still waking up,
// so the public query gets one more round after a pause before giving up.
// A foreground cache miss pays it too: with the database down, a /p/[slug]
// miss can wait for it twice (proxy and page), so it stays short until the
// Vercel logs show how long the compute really takes to wake up.
export const PUBLIC_QUERY_RETRY_DELAYS_MS = [1000]

export class PublicQueryConnectionError extends Error {
  constructor(key: string, cause: unknown) {
    super(`[public-cache] ${key}: database connection failed after retries`, { cause })
    this.name = "PublicQueryConnectionError"
  }
}

// When this throws while revalidating a stale entry, Next.js keeps serving the
// stale value and logs the error. The Neon adapter's raw WebSocket failure is
// an `ErrorEvent` that logs as `ErrorEvent { type: 'error' }`, so it's wrapped
// in an Error that says which query failed and why.
export function resilientPublicQuery<Args extends unknown[], Result>(
  query: (...args: Args) => Promise<Result>,
  key: string,
  { delaysMs = PUBLIC_QUERY_RETRY_DELAYS_MS }: { delaysMs?: number[] } = {},
): (...args: Args) => Promise<Result> {
  return async (...args) => {
    try {
      return await withConnectionRetry(() => query(...args), { delaysMs })
    } catch (error) {
      if (isRetryableConnectionError(error)) throw new PublicQueryConnectionError(key, error)
      throw error
    }
  }
}

// Public surfaces (landing, /p, /agente, /propiedades, OG images) are
// hit by crawlers and uptime pings around the clock. Every uncached query
// keeps the Neon compute from autosuspending, so their reads go through this
// cache and every write that changes what they show must call
// invalidatePublicListings(). Cached values are JSON-serialized: return
// numbers/strings, never Prisma Decimal or Date.
export function cachePublicQuery<Args extends unknown[], Result>(
  query: (...args: Args) => Promise<Result>,
  key: string,
  options: { delaysMs?: number[] } = {},
): (...args: Args) => Promise<Result> {
  // unstable_cache keys entries on the callback's source, which is now the
  // retry wrapper, and prints the whole key when a revalidation fails. A short
  // hash of the query's source keeps a change to the query busting its cached
  // entries without dumping that source into every log line.
  return unstable_cache(resilientPublicQuery(query, key, options), [key, querySourceHash(query)], {
    tags: [PUBLIC_LISTINGS_TAG],
    revalidate: 60 * 60 * 24,
  })
}

export function querySourceHash(query: (...args: never[]) => unknown) {
  return createHash("sha1").update(query.toString()).digest("hex").slice(0, 12)
}

export function invalidatePublicListings() {
  revalidateTag(PUBLIC_LISTINGS_TAG, { expire: 0 })
}
