// The authorization server sends the agent to /login and the consent page
// with its signed query (…&exp=…&sig=…). Everything up to `sig` must be sent
// back untouched so the server can verify it and resume the flow.
export function signedOAuthQuery(search: string): string | undefined {
  const params = new URLSearchParams(search)
  if (!params.has("sig")) return undefined
  const signed = new URLSearchParams()
  for (const [key, value] of params) {
    signed.append(key, value)
    if (key === "sig") break
  }
  return signed.toString()
}

export function oauthRedirectURL(result: unknown): string | undefined {
  if (typeof result !== "object" || result === null) return undefined
  const { redirect, url } = result as { redirect?: unknown; url?: unknown }
  return redirect === true && typeof url === "string" ? url : undefined
}

// Shown on the consent screen: a client's name is self-declared at dynamic
// registration, but where the authorization code goes is not.
export function redirectTarget(redirectURI: string | undefined): string | undefined {
  if (!redirectURI) return undefined
  try {
    const url = new URL(redirectURI)
    return url.host || url.protocol.replace(/:$/, "")
  } catch {
    return undefined
  }
}
