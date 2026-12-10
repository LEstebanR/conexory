import { afterAll, afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test"
import { APIError } from "better-auth/api"
import { exportJWK, generateKeyPair, SignJWT } from "jose"
import * as reportErrorModule from "@/lib/report-error"
import {
  accessTokenVerifyOptions,
  authInfoFromPayload,
  createAccessTokenVerifier,
  createMcpTokenVerifier,
  verifyMcpToken,
} from "./auth"

const mockReportError = spyOn(reportErrorModule, "reportError").mockImplementation(() => Promise.resolve())
afterAll(() => mockReportError.mockRestore())
beforeEach(() => mockReportError.mockClear())

const req = new Request("https://conexory.com/api/mcp")
const grantActive = async () => true

describe("authInfoFromPayload", () => {
  test("maps the token's subject to the user and keeps client, scopes and expiry", () => {
    expect(authInfoFromPayload("tok", { sub: "user-1", azp: "claude", scope: "account:read offline_access", exp: 123 })).toEqual({
      token: "tok",
      clientId: "claude",
      scopes: ["account:read", "offline_access"],
      expiresAt: 123,
      extra: { userId: "user-1" },
    })
  })

  test("falls back to client_id and tolerates missing claims", () => {
    expect(authInfoFromPayload("tok", { sub: "user-1", client_id: "chatgpt" })).toMatchObject({
      clientId: "chatgpt",
      scopes: [],
      expiresAt: undefined,
    })
    expect(authInfoFromPayload("tok", { sub: "user-1" })?.clientId).toBe("")
  })

  test("rejects a token without a user", () => {
    expect(authInfoFromPayload("tok", {})).toBeUndefined()
    expect(authInfoFromPayload("tok", { sub: "" })).toBeUndefined()
  })
})

describe("createMcpTokenVerifier", () => {
  test("returns nothing without a bearer token, without calling the verifier", async () => {
    let calls = 0
    const verify = createMcpTokenVerifier(async () => {
      calls++
      return { sub: "user-1" }
    }, grantActive)
    expect(await verify(req)).toBeUndefined()
    expect(calls).toBe(0)
  })

  test("resolves a valid token to its user", async () => {
    const verify = createMcpTokenVerifier(async (token) => ({ sub: `user-of-${token}` }), grantActive)
    expect((await verify(req, "abc"))?.extra).toEqual({ userId: "user-of-abc" })
  })

  test("treats an invalid or expired token as unauthenticated without reporting it", async () => {
    const verify = createMcpTokenVerifier(async () => {
      throw new APIError("UNAUTHORIZED", { message: "token expired" })
    }, grantActive)
    expect(await verify(req, "abc")).toBeUndefined()
    expect(mockReportError).not.toHaveBeenCalled()
  })

  test("rejects a valid token whose app was revoked", async () => {
    const checks: unknown[][] = []
    const verify = createMcpTokenVerifier(
      async () => ({ sub: "user-1", azp: "claude", iat: 1700000000 }),
      async (...args) => {
        checks.push(args)
        return false
      },
    )
    expect(await verify(req, "abc")).toBeUndefined()
    expect(checks).toEqual([["user-1", "claude", 1700000000]])
  })

  test("doesn't check the grant of a token without a user", async () => {
    let checks = 0
    const verify = createMcpTokenVerifier(async () => ({ azp: "claude" }), async () => {
      checks++
      return true
    })
    expect(await verify(req, "abc")).toBeUndefined()
    expect(checks).toBe(0)
  })

  test("reports and rethrows an infrastructure failure", async () => {
    const failure = new Error("Jwks failed: fetch failed")
    const verify = createMcpTokenVerifier(async () => {
      throw failure
    }, grantActive)
    await expect(verify(req, "abc")).rejects.toBe(failure)
    expect(mockReportError).toHaveBeenCalledWith("MCP access token verification failed", failure)
  })
})

describe("access token verification", () => {
  const BASE = "https://conexory.com"
  const savedEnv = { BETTER_AUTH_URL: process.env.BETTER_AUTH_URL, VERCEL_URL: process.env.VERCEL_URL }
  const keys = generateKeyPair("EdDSA")
  let jwksCalls = 0
  let jwksDown = false
  const verify = createMcpTokenVerifier(
    createAccessTokenVerifier(async () => {
      jwksCalls++
      if (jwksDown) throw new Error("database unreachable")
      return { keys: [{ ...(await exportJWK((await keys).publicKey)), kid: "key-1", alg: "EdDSA" }] }
    }),
    grantActive,
  )

  beforeEach(() => {
    process.env.BETTER_AUTH_URL = BASE
    jwksCalls = 0
    jwksDown = false
  })
  afterEach(() => {
    for (const [key, value] of Object.entries(savedEnv)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  })

  async function sign(claims: { iss?: string; aud?: string; exp?: number; kid?: string } = {}) {
    const jwt = new SignJWT({ sub: "user-1", azp: "claude", scope: "account:read offline_access" })
      .setProtectedHeader({ alg: "EdDSA", kid: claims.kid ?? "key-1" })
      .setIssuer(claims.iss ?? `${BASE}/api/auth`)
      .setAudience(claims.aud ?? `${BASE}/api/mcp`)
      .setIssuedAt()
      .setExpirationTime(claims.exp ?? "1h")
    return jwt.sign((await keys).privateKey)
  }

  test("expects better-auth's issuer under /api/auth and /api/mcp as audience", () => {
    expect(accessTokenVerifyOptions("https://ignored.test")).toEqual({ issuer: `${BASE}/api/auth`, audience: `${BASE}/api/mcp` })
  })

  test("falls back to the request origin without a configured auth URL", () => {
    delete process.env.BETTER_AUTH_URL
    delete process.env.VERCEL_URL
    expect(accessTokenVerifyOptions("http://localhost:3000").audience).toBe("http://localhost:3000/api/mcp")
  })

  test("accepts a token issued by the OAuth server for this resource", async () => {
    expect(await verify(req, await sign())).toMatchObject({
      clientId: "claude",
      scopes: ["account:read", "offline_access"],
      extra: { userId: "user-1" },
    })
  })

  test("rejects tokens with the wrong issuer or audience, expired or malformed", async () => {
    expect(await verify(req, await sign({ iss: BASE }))).toBeUndefined()
    expect(await verify(req, await sign({ aud: `${BASE}/api/otra` }))).toBeUndefined()
    expect(await verify(req, await sign({ exp: Math.floor(Date.now() / 1000) - 60 }))).toBeUndefined()
    expect(await verify(req, "not-a-jwt")).toBeUndefined()
    expect(mockReportError).not.toHaveBeenCalled()
  })

  test("reports a key store outage instead of passing it off as a bad token", async () => {
    jwksDown = true
    await expect(verify(req, await sign({ kid: "rotated-key" }))).rejects.toThrow("database unreachable")
    expect(jwksCalls).toBe(1)
    expect(mockReportError).toHaveBeenCalledTimes(1)
  })
})

test("rejects a bogus token on the real verifier without loading keys", async () => {
  expect(await verifyMcpToken(req, "not-a-jwt")).toBeUndefined()
})
