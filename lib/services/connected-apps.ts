import { prisma } from "@/lib/prisma"
import type { Db, ServiceResult } from "./types"

// Mirrors MCP_WRITE_SCOPE from #267 (properties:write); switch to that constant once both are on main.
const PROPERTIES_WRITE_SCOPE = "properties:write"

export type ConnectedApp = {
  id: string
  name: string
  uri: string | null
  scopes: string[]
  canManageProperties: boolean
  connectedAt: Date | null
}

export async function listConnectedApps(userId: string, db: Db = prisma): Promise<ConnectedApp[]> {
  const consents = await db.oauthConsent.findMany({
    where: { userId },
    select: { id: true, scopes: true, createdAt: true, client: { select: { name: true, uri: true } } },
    orderBy: { createdAt: "desc" },
  })
  return consents.map((consent) => ({
    id: consent.id,
    name: consent.client.name || "App sin nombre",
    uri: consent.client.uri,
    scopes: consent.scopes,
    canManageProperties: consent.scopes.includes(PROPERTIES_WRITE_SCOPE),
    connectedAt: consent.createdAt,
  }))
}

// Access tokens are self-contained JWTs, so deleting their rows alone wouldn't stop
// them: the MCP endpoint also checks the consent on every call (isGrantActive).
// Refresh tokens go too, so the app can't mint new access tokens.
export async function revokeConnectedApp(userId: string, consentId: string, db: Db = prisma): Promise<ServiceResult> {
  const consent = await db.oauthConsent.findFirst({ where: { id: consentId, userId }, select: { clientId: true } })
  if (!consent) return { success: false, error: "No encontramos esa app conectada." }

  const grant = { userId, clientId: consent.clientId }
  await db.$transaction([
    db.oauthRefreshToken.deleteMany({ where: grant }),
    db.oauthAccessToken.deleteMany({ where: grant }),
    db.mcpRateLimit.deleteMany({ where: grant }),
    db.oauthConsent.deleteMany({ where: grant }),
  ])
  return { success: true }
}

// A token issued before the current consent belongs to an earlier, revoked grant:
// reconnecting creates a new consent, which must not revive old tokens.
export async function isGrantActive(
  userId: string,
  clientId: string,
  issuedAtSeconds: number | undefined,
  db: Db = prisma,
): Promise<boolean> {
  if (!clientId) return false
  const consent = await db.oauthConsent.findFirst({ where: { userId, clientId }, select: { createdAt: true } })
  if (!consent) return false
  if (issuedAtSeconds === undefined || !consent.createdAt) return true
  return issuedAtSeconds >= Math.floor(consent.createdAt.getTime() / 1000)
}
