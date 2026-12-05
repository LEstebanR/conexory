import { oauthProviderAuthServerMetadata } from "@better-auth/oauth-provider"
import { auth } from "@/lib/auth"

// The issuer lives under /api/auth, so RFC 8414 clients look for
// /.well-known/oauth-authorization-server/api/auth; older ones try the root.
export const GET = oauthProviderAuthServerMetadata(auth)
