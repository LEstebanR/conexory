import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { authBaseURL, isLoopbackRedirect, mcpProtectedResourceMetadata } from "./oauth"

const ENV_KEYS = [
  "BETTER_AUTH_URL",
  "VERCEL_URL",
  "VERCEL_ENV",
  "VERCEL_PROJECT_PRODUCTION_URL",
] as const
const saved: Partial<Record<(typeof ENV_KEYS)[number], string>> = {}

beforeEach(() => {
  for (const key of ENV_KEYS) {
    saved[key] = process.env[key]
    delete process.env[key]
  }
})

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (saved[key] === undefined) delete process.env[key]
    else process.env[key] = saved[key]
  }
})

describe("authBaseURL", () => {
  test("prefers BETTER_AUTH_URL", () => {
    process.env.BETTER_AUTH_URL = "https://conexory.com"
    process.env.VERCEL_URL = "conexory-abc.vercel.app"
    expect(authBaseURL()).toBe("https://conexory.com")
  })

  test("falls back to the current Vercel deploy, treating an empty BETTER_AUTH_URL as absent", () => {
    process.env.BETTER_AUTH_URL = ""
    process.env.VERCEL_URL = "conexory-abc.vercel.app"
    expect(authBaseURL()).toBe("https://conexory-abc.vercel.app")
  })

  test("uses the stable production domain in production, not the per-deploy URL", () => {
    process.env.VERCEL_ENV = "production"
    process.env.VERCEL_PROJECT_PRODUCTION_URL = "conexory.com"
    process.env.VERCEL_URL = "conexory-abc.vercel.app"
    expect(authBaseURL()).toBe("https://conexory.com")
  })

  test("keeps the current deploy on previews even when a production domain exists", () => {
    process.env.VERCEL_ENV = "preview"
    process.env.VERCEL_PROJECT_PRODUCTION_URL = "conexory.com"
    process.env.VERCEL_URL = "conexory-git-feat-abc.vercel.app"
    expect(authBaseURL()).toBe("https://conexory-git-feat-abc.vercel.app")
  })

  test("is undefined when nothing is configured", () => {
    expect(authBaseURL()).toBeUndefined()
  })
})

describe("mcpProtectedResourceMetadata", () => {
  test("points the MCP resource at this deploy's authorization server", () => {
    process.env.VERCEL_URL = "conexory-abc.vercel.app"
    expect(mcpProtectedResourceMetadata("https://ignored.example")).toEqual({
      resource: "https://conexory-abc.vercel.app/api/mcp",
      authorization_servers: ["https://conexory-abc.vercel.app/api/auth"],
      scopes_supported: ["account:read", "properties:write", "offline_access"],
      bearer_methods_supported: ["header"],
    })
  })

  test("uses the request origin when no base URL is configured", () => {
    expect(mcpProtectedResourceMetadata("http://localhost:3000").resource).toBe(
      "http://localhost:3000/api/mcp"
    )
  })
})

describe("isLoopbackRedirect", () => {
  test("accepts the loopback callbacks local MCP clients register", () => {
    expect(isLoopbackRedirect(new URL("http://localhost:33418/callback"))).toBe(true)
    expect(isLoopbackRedirect(new URL("http://127.0.0.1:6274/oauth/callback"))).toBe(true)
    expect(isLoopbackRedirect(new URL("http://[::1]:8080/cb"))).toBe(true)
  })

  test("rejects every other host", () => {
    expect(isLoopbackRedirect(new URL("http://example.com/cb"))).toBe(false)
    expect(isLoopbackRedirect(new URL("http://localhost.example.com/cb"))).toBe(false)
    expect(isLoopbackRedirect(new URL("http://127.0.0.1.nip.io/cb"))).toBe(false)
    expect(isLoopbackRedirect(new URL("http://192.168.1.10/cb"))).toBe(false)
  })
})
