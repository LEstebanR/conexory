import { describe, expect, test } from "bun:test"
import { oauthRedirectURL, redirectTarget, signedOAuthQuery } from "./oauth-query"

describe("signedOAuthQuery", () => {
  test("keeps every param up to and including sig", () => {
    expect(signedOAuthQuery("?client_id=a&scope=account%3Aread&exp=1&sig=s&extra=1")).toBe(
      "client_id=a&scope=account%3Aread&exp=1&sig=s"
    )
  })

  test("returns undefined for a normal login without a signed query", () => {
    expect(signedOAuthQuery("?redirect=/dashboard")).toBeUndefined()
  })
})

describe("oauthRedirectURL", () => {
  test("extracts the url of a redirect result", () => {
    expect(oauthRedirectURL({ redirect: true, url: "https://claude.ai/cb?code=1" })).toBe(
      "https://claude.ai/cb?code=1"
    )
  })

  test("ignores a plain sign-in result", () => {
    expect(oauthRedirectURL({ token: "t", user: {} })).toBeUndefined()
    expect(oauthRedirectURL(null)).toBeUndefined()
  })
})

describe("redirectTarget", () => {
  test("shows the host the code is sent to", () => {
    expect(redirectTarget("https://claude.ai/api/mcp/auth_callback")).toBe("claude.ai")
    expect(redirectTarget("http://localhost:6274/oauth/callback")).toBe("localhost:6274")
  })

  test("falls back to the scheme for native app redirects", () => {
    expect(redirectTarget("cursor://anysphere.cursor-mcp/oauth/callback")).toBe("anysphere.cursor-mcp")
    expect(redirectTarget("myapp:/callback")).toBe("myapp")
  })

  test("is undefined for a missing or malformed uri", () => {
    expect(redirectTarget(undefined)).toBeUndefined()
    expect(redirectTarget("not a url")).toBeUndefined()
  })
})
