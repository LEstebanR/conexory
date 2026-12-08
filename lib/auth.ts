import { betterAuth } from "better-auth"
import { prismaAdapter } from "better-auth/adapters/prisma"
import { nextCookies } from "better-auth/next-js"
import { jwt } from "better-auth/plugins"
import { oauthProvider } from "@better-auth/oauth-provider"
import { headers } from "next/headers"
import { unstable_rethrow } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { authBaseURL, isLoopbackRedirect, MCP_RESOURCE_PATH, MCP_SCOPES } from "@/lib/oauth"
import { sendResetPasswordEmail, sendVerificationEmail, sendWelcome } from "@/lib/email"
import { reportError } from "@/lib/report-error"
import { forgetSignupSource, signupSourceFromCookies } from "@/lib/attribution"
import { trackSignupCompleted } from "@/lib/analytics"
import { anonymousIdFromCookies, forgetAnonymousId } from "@/lib/posthog"

const baseURL = authBaseURL()

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),

  baseURL,

  trustedOrigins: [
    ...(process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : []),
    ...(process.env.VERCEL_BRANCH_URL
      ? [`https://${process.env.VERCEL_BRANCH_URL}`]
      : []),
  ],

  emailAndPassword: {
    enabled: true,
    autoSignIn: true,
    minPasswordLength: 8,
    sendResetPassword: async ({ user, url }) => {
      await sendResetPasswordEmail(user.email, user.name, url)
    },
  },

  // requireEmailVerification stays off: sign-up keeps autoSignIn so the
  // "under 60 seconds" flow isn't blocked at auth. Verification is enforced
  // one layer up, in app/dashboard/layout.tsx.
  emailVerification: {
    sendVerificationEmail: async ({ user, url }) => {
      await sendVerificationEmail(user.email, user.name, url)
    },
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    // Google sign-ups arrive already verified and get their welcome email from
    // the user.create hook below; email/password sign-ups get it here instead,
    // once they've actually clicked the link — not bundled with the
    // verification email itself.
    afterEmailVerification: async (user) => {
      await sendWelcome(user.email, user.name).catch(() => null)
    },
  },

  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID as string,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
    },
  },

  account: {
    accountLinking: {
      enabled: true,
      trustedProviders: ["google"],
      // emailVerified is false by default and we don't enforce verification,
      // so don't block linking when the local account has emailVerified=false.
      requireLocalEmailVerified: false,
    },
  },

  session: {
    expiresIn: 60 * 60 * 24 * 7,   // 7 days
    updateAge: 60 * 60 * 24,        // refreshes if the session is older than 1 day
    cookieCache: {
      enabled: false,               // disabled: plan changes (isPremium) must reflect immediately
    },
  },

  user: {
    additionalFields: {
      isPremium: {
        type: "boolean",
        defaultValue: false,
        input: false,
      },
      role: {
        type: "string",
        defaultValue: "user",
        input: false,
      },
      signupSource: {
        type: "string",
        required: false,
        input: false,
        returned: false,
      },
    },
  },

  databaseHooks: {
    user: {
      create: {
        // Both email and Google sign-ups reach this hook with the request's
        // cookies, so attribution is read here once instead of per flow.
        before: async (user, ctx) => {
          const signupSource = signupSourceFromCookies(ctx)
          return signupSource ? { data: { ...user, signupSource } } : undefined
        },
        // Google OAuth sign-ups land here already verified, so send the welcome
        // email right away. Email/password sign-ups start unverified — theirs is
        // sent from emailVerification.afterEmailVerification instead, so it
        // doesn't arrive bundled with the verification email. Best-effort: never
        // block account creation on Resend.
        after: async (user, ctx) => {
          await trackSignupCompleted(user, signupSourceFromCookies(ctx), anonymousIdFromCookies(ctx))
          forgetSignupSource(ctx)
          forgetAnonymousId(ctx)
          if (user.emailVerified) {
            await sendWelcome(user.email, user.name).catch(() => null)
          }
        },
      },
    },
  },

  // Must stay last: lets Server Actions set the session cookie via next/headers.
  plugins: [
    jwt(),
    oauthProvider({
      loginPage: "/login",
      consentPage: "/oauth/consentimiento",
      scopes: [...MCP_SCOPES],
      // Every token must belong to an agent who consented; client_credentials
      // would let any self-registered client mint user-less tokens.
      grantTypes: ["authorization_code", "refresh_token"],
      // Claude and ChatGPT register themselves on the fly as public clients
      // (PKCE, no secret); there's no pre-shared credential to require.
      allowDynamicClientRegistration: true,
      allowUnauthenticatedClientRegistration: true,
      // Local assistants (Claude Code, Cursor) register as web clients with an
      // http://localhost callback; 1.7 rejects that unless allowed here.
      allowInsecureRedirectUri: isLoopbackRedirect,
      // allowedScopes is explicit because the seed would otherwise write null
      // into a Prisma scalar list, which Prisma rejects.
      resources: baseURL
        ? [{ identifier: `${baseURL}${MCP_RESOURCE_PATH}`, name: "Conexory MCP", allowedScopes: [...MCP_SCOPES] }]
        : undefined,
      // Clients self-register through DCR and are never linked to a resource
      // row, so the default per-client check would refuse every MCP token.
      enforcePerClientResources: false,
      // The config is the source of truth for the MCP resource: "merge" updates
      // the stored row when MCP_SCOPES changes, instead of keeping the first seed.
      resourceSeedMode: "merge",
    }),
    nextCookies(),
  ],
})

export type Session = typeof auth.$Infer.Session
export type User = typeof auth.$Infer.Session.user

// better-auth throws instead of resolving to null when it can't reach the
// session store (e.g. a transient DB blip) — treat that the same as "no
// session" so callers redirect to /login instead of the request crashing.
export async function getSession() {
  try {
    return await auth.api.getSession({ headers: await headers() })
  } catch (error) {
    unstable_rethrow(error)
    // Degrading to "no session" logs the agent out silently, so keep a trail:
    // a spike here is people being kicked to /login, not people not logged in.
    await reportError("getSession failed, treating the agent as signed out", error)
    return null
  }
}
