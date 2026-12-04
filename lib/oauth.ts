export const MCP_SCOPES = ["account:read", "offline_access"] as const
export const MCP_RESOURCE_PATH = "/api/mcp"

// On Vercel previews the URL is dynamic: if there's no fixed BETTER_AUTH_URL,
// derive the base from the current deploy so the origin check doesn't fail.
export function authBaseURL(): string | undefined {
  return (
    process.env.BETTER_AUTH_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined)
  )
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
