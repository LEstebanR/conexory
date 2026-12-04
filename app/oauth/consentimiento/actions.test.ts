import { describe, test, expect, mock } from "bun:test"
import { APIError } from "better-auth/api"

const mockConsent = mock((...args: [unknown]) => {
  void args
  return Promise.resolve<unknown>({ redirect: true, url: "https://claude.ai/api/mcp/auth_callback?code=c" })
})
mock.module("@/lib/auth", () => ({
  auth: { api: { oauth2Consent: mockConsent } },
  getSession: () => Promise.resolve(null),
}))

const { consentAction } = await import("./actions")

function formData(fields: Record<string, string>): FormData {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}

const signed = "client_id=abc&scope=account%3Aread&exp=1&sig=xyz"

describe("consentAction", () => {
  test("accepting sends the signed query and follows the redirect back to the client", async () => {
    await expect(consentAction({}, formData({ accept: "true", oauth_query: signed }))).rejects.toThrow(
      "REDIRECT:https://claude.ai/api/mcp/auth_callback?code=c"
    )
    const call = mockConsent.mock.calls.at(-1)?.[0] as { body: Record<string, unknown> }
    expect(call.body).toEqual({ accept: true, oauth_query: signed })
    // oauth-provider rejects direct calls without a Request ("request not found").
    expect((call as unknown as { request?: unknown }).request).toBeInstanceOf(Request)
  })

  test("cancelling sends accept=false", async () => {
    mockConsent.mockImplementationOnce(() =>
      Promise.resolve({ redirect: true, url: "https://claude.ai/cb?error=access_denied" })
    )
    await expect(consentAction({}, formData({ accept: "false", oauth_query: signed }))).rejects.toThrow(
      "REDIRECT:https://claude.ai/cb?error=access_denied"
    )
    const call = mockConsent.mock.calls.at(-1)?.[0] as { body: Record<string, unknown> }
    expect(call.body.accept).toBe(false)
  })

  test("rejects a submission without the signed query", async () => {
    const callsBefore = mockConsent.mock.calls.length
    const result = await consentAction({}, formData({ accept: "true" }))
    expect(result.error).toBeDefined()
    expect(mockConsent.mock.calls.length).toBe(callsBefore)
  })

  test("shows a friendly error when the signed query expired", async () => {
    mockConsent.mockImplementationOnce(() =>
      Promise.reject(new APIError("BAD_REQUEST", { error: "invalid_signature" }))
    )
    const result = await consentAction({}, formData({ accept: "true", oauth_query: signed }))
    expect(result.error).toContain("expiró")
  })

  test("returns an error if better-auth doesn't hand back a redirect", async () => {
    mockConsent.mockImplementationOnce(() => Promise.resolve({}))
    const result = await consentAction({}, formData({ accept: "true", oauth_query: signed }))
    expect(result.error).toBeDefined()
  })
})
