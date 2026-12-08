export const MCP_SCOPES = ["account:read", "properties:write", "offline_access"] as const
export const MCP_WRITE_SCOPE: (typeof MCP_SCOPES)[number] = "properties:write"
export const MCP_RESOURCE_PATH = "/api/mcp"

// The base doubles as the OAuth issuer, so production must use its stable
// domain: VERCEL_URL changes on every deploy and would invalidate the tokens
// of every connected assistant. Previews have no stable domain, so they fall
// back to the current deploy so the origin check doesn't fail.
export function authBaseURL(): string | undefined {
  if (process.env.BETTER_AUTH_URL) return process.env.BETTER_AUTH_URL
  if (process.env.VERCEL_ENV === "production" && process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  }
  return process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined
}

export function isLoopbackRedirect(url: URL): boolean {
  return url.hostname === "localhost" || url.hostname === "[::1]" || /^127(\.\d{1,3}){3}$/.test(url.hostname)
}

// RFC 9728 metadata for the MCP endpoint: tells Claude/ChatGPT which
// authorization server issues tokens for it and which scopes to ask for.
export function mcpProtectedResourceMetadata(origin: string) {
  const base = authBaseURL() ?? origin
  return {
    resource: `${base}${MCP_RESOURCE_PATH}`,
    authorization_servers: [`${base}/api/auth`],
    scopes_supported: [...MCP_SCOPES],
    bearer_methods_supported: ["header"],
  }
}
