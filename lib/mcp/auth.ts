import type { AuthInfo } from "@modelcontextprotocol/server"
import { APIError, isAPIError } from "better-auth/api"
import { verifyJwsAccessToken } from "better-auth/oauth2"
import { decodeProtectedHeader, errors, type JSONWebKeySet } from "jose"
import { auth } from "@/lib/auth"
import { authBaseURL, MCP_RESOURCE_PATH } from "@/lib/oauth"
import { touchLastSeen } from "@/lib/last-seen"
import { reportError } from "@/lib/report-error"
import { isGrantActive } from "@/lib/services/connected-apps"

type AccessTokenPayload = {
  sub?: unknown
  azp?: unknown
  client_id?: unknown
  scope?: unknown
  exp?: unknown
  iat?: unknown
}

export type VerifyAccessToken = (token: string, origin: string) => Promise<AccessTokenPayload>

export type IsGrantActive = (userId: string, clientId: string, issuedAtSeconds: number | undefined) => Promise<boolean>

export function authInfoFromPayload(token: string, payload: AccessTokenPayload): AuthInfo | undefined {
  if (typeof payload.sub !== "string" || !payload.sub) return undefined
  const clientId = payload.azp ?? payload.client_id
  return {
    token,
    clientId: typeof clientId === "string" ? clientId : "",
    scopes: typeof payload.scope === "string" ? payload.scope.split(" ").filter(Boolean) : [],
    expiresAt: typeof payload.exp === "number" ? payload.exp : undefined,
    extra: { userId: payload.sub },
  }
}

// better-auth signals a bad, expired or foreign token with an APIError (→ 401);
// anything else (JWKS unreachable, misconfiguration) is our failure and gets reported.
// A valid signature isn't enough: the agent may have revoked the app since the
// token was issued, so the grant is checked on every call.
export function createMcpTokenVerifier(verifyAccessToken: VerifyAccessToken, isGrantActive: IsGrantActive) {
  return async (req: Request, bearerToken?: string): Promise<AuthInfo | undefined> => {
    if (!bearerToken) return undefined
    try {
      const payload = await verifyAccessToken(bearerToken, new URL(req.url).origin)
      const authInfo = authInfoFromPayload(bearerToken, payload)
      if (!authInfo) return undefined
      const issuedAt = typeof payload.iat === "number" ? payload.iat : undefined
      const active = await isGrantActive(authInfo.extra!.userId as string, authInfo.clientId, issuedAt)
      return active ? authInfo : undefined
    } catch (error) {
      if (isAPIError(error)) return undefined
      await reportError("MCP access token verification failed", error)
      throw error
    }
  }
}

// Explicit because better-auth's resource client defaults the issuer to the bare
// base URL, while tokens are issued under /api/auth.
export function accessTokenVerifyOptions(origin: string) {
  const base = authBaseURL() ?? origin
  return { issuer: `${base}/api/auth`, audience: `${base}${MCP_RESOURCE_PATH}` }
}

const JWKS_OUTAGES = new Set([errors.JWKSTimeout.code, errors.JWKSInvalid.code, errors.JWKSMultipleMatchingKeys.code])

// Keys come straight from the JWT plugin instead of an HTTP round trip to our own
// /api/auth/jwks, which deployment protection blocks on previews.
export function createAccessTokenVerifier(fetchJwks: () => Promise<JSONWebKeySet | undefined>): VerifyAccessToken {
  return async (token, origin) => {
    try {
      decodeProtectedHeader(token)
    } catch {
      throw new APIError("UNAUTHORIZED", { message: "malformed access token" })
    }
    try {
      return await verifyJwsAccessToken(token, { jwksFetch: fetchJwks, verifyOptions: accessTokenVerifyOptions(origin) })
    } catch (error) {
      if (error instanceof errors.JOSEError && !JWKS_OUTAGES.has(error.code)) {
        throw new APIError("UNAUTHORIZED", { message: "invalid access token" })
      }
      throw error
    }
  }
}

const verifyToken = createMcpTokenVerifier(
  createAccessTokenVerifier(() => auth.api.getJwks()),
  isGrantActive,
)

export async function verifyMcpToken(req: Request, bearerToken?: string): Promise<AuthInfo | undefined> {
  const authInfo = await verifyToken(req, bearerToken)
  if (authInfo) await touchLastSeen(authInfo.extra!.userId as string)
  return authInfo
}
