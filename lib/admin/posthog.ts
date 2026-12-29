import { unstable_cache } from "next/cache"
import { z } from "zod"
import { POSTHOG_UI_HOST } from "@/lib/posthog"
import { reportError } from "@/lib/report-error"

const CACHE_SECONDS = 15 * 60
const TIMEOUT_MS = 8_000
const ERROR_DAYS = 7
const TRAFFIC_MONTHS = 12

export const POSTHOG_ERRORS_URL = `${POSTHOG_UI_HOST}/error_tracking`

export type MonthTraffic = { month: string; landingVisits: number; signupClicks: number }
export type NamedCount = { name: string; count: number }
export type ErrorGroup = { type: string; message: string; count: number; lastSeen: string }

function credentials() {
  const key = process.env.POSTHOG_QUERY_KEY
  const projectId = process.env.POSTHOG_PROJECT_ID
  return key && projectId ? { key, projectId } : null
}

export function hasPostHogQueries(): boolean {
  return credentials() !== null
}

const ResponseSchema = z.object({ results: z.array(z.array(z.unknown())) })

export async function runHogQL(name: string, query: string): Promise<unknown[][]> {
  const access = credentials()
  if (!access) throw new Error("PostHog queries are not configured")
  const response = await fetch(`${POSTHOG_UI_HOST}/api/projects/${access.projectId}/query/`, {
    method: "POST",
    headers: { Authorization: `Bearer ${access.key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: { kind: "HogQLQuery", query }, name }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 300)
    throw new Error(`PostHog query ${name} failed: ${response.status} ${detail}`)
  }
  return ResponseSchema.parse(await response.json()).results
}

// Failures are thrown inside the cache, so only good answers are stored, and
// turned into null outside it: the admin page works without PostHog.
function cachedQuery<T>(name: string, query: string, parse: (rows: unknown[][]) => T): () => Promise<T | null> {
  return async () => {
    if (!hasPostHogQueries()) return null
    try {
      const load = unstable_cache(async () => parse(await runHogQL(name, query)), [name, query], {
        revalidate: CACHE_SECONDS,
      })
      return await load()
    } catch (error) {
      await reportError("PostHog admin query failed", error, { name })
      return null
    }
  }
}

export const getMonthlyTraffic = cachedQuery<MonthTraffic[]>(
  "admin monthly traffic",
  `SELECT formatDateTime(toTimeZone(timestamp, 'America/Bogota'), '%Y-%m') AS month,
     uniqIf(distinct_id, event = '$pageview' AND properties.$pathname = '/') AS landing,
     countIf(event = 'landing_cta_clicked' AND properties.cta = 'register') AS clicks
   FROM events
   WHERE event IN ('$pageview', 'landing_cta_clicked') AND properties.environment = 'production'
     AND timestamp > now() - INTERVAL ${TRAFFIC_MONTHS} MONTH
   GROUP BY month ORDER BY month DESC LIMIT 100`,
  (rows) =>
    rows.map(([month, landing, clicks]) => ({
      month: String(month),
      landingVisits: Number(landing),
      signupClicks: Number(clicks),
    })),
)

const toNamedCounts = (rows: unknown[][]) => rows.map(([name, count]) => ({ name: String(name), count: Number(count) }))

export const getTopPages = cachedQuery<NamedCount[]>(
  "admin top pages",
  `SELECT properties.$pathname AS path, uniq(distinct_id) AS visits
   FROM events
   WHERE event = '$pageview' AND properties.environment = 'production' AND timestamp > now() - INTERVAL 30 DAY
   GROUP BY path ORDER BY visits DESC LIMIT 8`,
  toNamedCounts,
)

export const getTrafficSources = cachedQuery<NamedCount[]>(
  "admin traffic sources",
  `SELECT multiIf(source IS NULL OR source IN ('', '$direct'), 'Directo', source) AS name, uniq(distinct_id) AS visits
   FROM (
     SELECT distinct_id, argMin(properties.$referring_domain, timestamp) AS source
     FROM events
     WHERE event = '$pageview' AND properties.environment = 'production' AND timestamp > now() - INTERVAL 30 DAY
     GROUP BY distinct_id
   )
   WHERE source IS NULL OR source NOT LIKE '%conexory.com'
   GROUP BY name ORDER BY visits DESC LIMIT 8`,
  toNamedCounts,
)

const ExceptionListSchema = z.array(z.object({ type: z.string().nullish(), value: z.string().nullish() })).min(1)

export function describeException(raw: unknown): { type: string; message: string } {
  let value = raw
  try {
    if (typeof raw === "string") value = JSON.parse(raw)
  } catch {}
  const [first] = ExceptionListSchema.safeParse(value).data ?? []
  return { type: first?.type || "Error", message: first?.value || "Sin mensaje" }
}

export const getErrorGroups = cachedQuery<ErrorGroup[]>(
  "admin errors",
  `SELECT any(properties.$exception_list) AS exception, count() AS total, toUnixTimestamp(max(timestamp)) AS last_seen
   FROM events
   WHERE event = '$exception' AND properties.environment = 'production'
     AND timestamp > now() - INTERVAL ${ERROR_DAYS} DAY
   GROUP BY properties.$exception_fingerprint ORDER BY total DESC LIMIT 30`,
  (rows) =>
    rows.map(([exception, total, lastSeen]) => ({
      ...describeException(exception),
      count: Number(total),
      lastSeen: new Date(Number(lastSeen) * 1000).toISOString(),
    })),
)
