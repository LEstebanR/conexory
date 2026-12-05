"use client"

import { createAuthClient } from "better-auth/react"
import { inferAdditionalFields } from "better-auth/client/plugins"
import { oauthProviderClient } from "@better-auth/oauth-provider/client"
import type { auth } from "@/lib/auth"

export const authClient = createAuthClient({
  // Use the current origin so auth works on any Vercel preview URL; the SSR
  // fallback is never used for real requests (better-auth runs in the browser).
  baseURL:
    typeof window !== "undefined"
      ? window.location.origin
      : "http://localhost:3000",
  // oauthProviderClient forwards the signed OAuth query on sign-in calls, so a
  // Google login started from an MCP authorization resumes that flow.
  plugins: [inferAdditionalFields<typeof auth>(), oauthProviderClient()],
})

export const { signIn, signUp, signOut, useSession, getSession } = authClient
