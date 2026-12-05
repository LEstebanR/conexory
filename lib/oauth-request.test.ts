import { afterEach, describe, expect, test } from "bun:test"
import { oauthRequestContext } from "./oauth-request"

const savedAuthURL = process.env.BETTER_AUTH_URL

afterEach(() => {
  if (savedAuthURL === undefined) delete process.env.BETTER_AUTH_URL
  else process.env.BETTER_AUTH_URL = savedAuthURL
})

describe("oauthRequestContext", () => {
  test("builds a POST request to the auth endpoint and returns plain results", async () => {
    process.env.BETTER_AUTH_URL = "https://conexory.com"
    const ctx = await oauthRequestContext("/oauth2/consent")
    expect(ctx.asResponse).toBe(false)
    expect(ctx.request.method).toBe("POST")
    expect(ctx.request.url).toBe("https://conexory.com/api/auth/oauth2/consent")
    expect(ctx.headers).toBeInstanceOf(Headers)
  })
})
