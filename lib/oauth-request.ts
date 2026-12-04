import { headers } from "next/headers"
import { authBaseURL } from "@/lib/oauth"

// oauth-provider's authorize step refuses direct auth.api calls that carry
// no Request, so Server Actions that resume an OAuth flow pass one built from
// the incoming headers.
export async function oauthRequestContext(path: string) {
  const incoming = await headers()
  const origin = authBaseURL() ?? `https://${incoming.get("host") ?? "localhost:3000"}`
  return {
    // With a request attached better-call answers with a Response by default.
    asResponse: false,
    headers: incoming,
    request: new Request(`${origin}/api/auth${path}`, { method: "POST", headers: incoming }),
  }
}
