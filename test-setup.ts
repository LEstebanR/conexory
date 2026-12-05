// Preloaded before every test file (see bunfig.toml [test] preload) so any
// module that reads these at import time — real or mocked — captures the
// same known values regardless of which test file imports it first.
process.env.MERCADOPAGO_ACCESS_TOKEN = "test_access_token_stub"
process.env.MERCADOPAGO_WEBHOOK_SECRET = "test_webhook_secret"
delete process.env.MERCADOPAGO_API_BASE
process.env.BETTER_AUTH_SECRET = "test_better_auth_secret"
// The oauth-provider plugin needs a static issuer URL at init; CI has neither
// BETTER_AUTH_URL nor VERCEL_URL, so any test loading the real lib/auth fails.
process.env.BETTER_AUTH_URL = "http://localhost:3000"

import { mock } from "bun:test"
import { AsyncLocalStorage } from "node:async_hooks"
import { NextRequest } from "next/dist/server/web/spec-extension/request"
import { NextResponse as RealNextResponse } from "next/dist/server/web/spec-extension/response"

Object.assign(globalThis, { AsyncLocalStorage })

const realCache = await import("next/cache")
export const mockRevalidateTag = mock((...args: unknown[]) => void args)
mock.module("next/cache", () => ({
  ...realCache,
  revalidatePath: mock((...args: unknown[]) => void args),
  revalidateTag: mockRevalidateTag,
}))

// Centralized here (rather than per test file) for the same reason as the env
// vars above: mock.module() replaces a module process-wide, not per file, so
// every test file mocking "next/headers"/"next/navigation" independently
// would race to decide the shared behavior. Both are simple enough that one
// shared implementation covers every action test.
mock.module("next/headers", () => ({
  headers: () => Promise.resolve(new Headers()),
}))

mock.module("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`REDIRECT:${path}`)
  },
  unstable_rethrow: () => {},
}))

mock.module("next/server", () => ({
  // Tests run outside a request scope, where the real after() throws.
  after: () => {
    throw new Error("`after` was called outside a request scope")
  },
  // The real classes, imported from their own files because next/server's
  // CommonJS re-export hides named exports from Bun; proxy.test.ts needs them.
  NextRequest,
  NextResponse: {
    next: RealNextResponse.next.bind(RealNextResponse),
    redirect: RealNextResponse.redirect.bind(RealNextResponse),
    rewrite: RealNextResponse.rewrite.bind(RealNextResponse),
    json: (data: unknown, init?: { status?: number }) =>
      new Response(JSON.stringify(data), {
        status: init?.status ?? 200,
        headers: { "content-type": "application/json" },
      }),
  },
}))
