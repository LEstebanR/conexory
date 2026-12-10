import { prisma } from "@/lib/prisma"
import type { Db } from "@/lib/services/types"

export const MCP_RATE_LIMIT = { requests: 60, windowSeconds: 60 }

export type RateLimitDecision = { allowed: true } | { allowed: false; retryAfterSeconds: number }

// One atomic upsert per request: a new window resets the counter, otherwise it
// increments, so concurrent calls from the same app can't both slip under the limit.
export async function consumeMcpRequest(
  userId: string,
  clientId: string,
  now: Date = new Date(),
  db: Db = prisma,
): Promise<RateLimitDecision> {
  const windowStartFloor = new Date(now.getTime() - MCP_RATE_LIMIT.windowSeconds * 1000)
  const [row] = await db.$queryRaw<{ count: number; windowStart: Date }[]>`
    INSERT INTO "mcp_rate_limits" ("userId", "clientId", "windowStart", "count")
    VALUES (${userId}, ${clientId}, ${now}, 1)
    ON CONFLICT ("userId", "clientId") DO UPDATE SET
      "windowStart" = CASE WHEN "mcp_rate_limits"."windowStart" <= ${windowStartFloor} THEN ${now} ELSE "mcp_rate_limits"."windowStart" END,
      "count" = CASE WHEN "mcp_rate_limits"."windowStart" <= ${windowStartFloor} THEN 1 ELSE "mcp_rate_limits"."count" + 1 END
    RETURNING "count", "windowStart"
  `
  if (!row || row.count <= MCP_RATE_LIMIT.requests) return { allowed: true }

  const windowEndsAt = new Date(row.windowStart).getTime() + MCP_RATE_LIMIT.windowSeconds * 1000
  return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((windowEndsAt - now.getTime()) / 1000)) }
}

export function rateLimitedResponse(retryAfterSeconds: number): Response {
  return Response.json(
    {
      jsonrpc: "2.0",
      id: null,
      error: {
        code: -32029,
        message:
          `Demasiadas solicitudes a Conexory: el límite es de ${MCP_RATE_LIMIT.requests} cada ` +
          `${MCP_RATE_LIMIT.windowSeconds} segundos. Espera ${retryAfterSeconds} segundos antes de intentarlo de nuevo.`,
      },
    },
    { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } },
  )
}
