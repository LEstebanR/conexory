import { NextResponse, type NextRequest } from "next/server"
import { getSessionCookie } from "better-auth/cookies"
import { MISSING_LISTING_HEADER, publicListingSlug } from "@/lib/listing-seo"
import {
  SIGNUP_SOURCE_COOKIE,
  SIGNUP_SOURCE_COOKIE_OPTIONS,
  signupSourceToRemember,
} from "@/lib/attribution"
import { RETURN_PATH_HEADER } from "@/lib/return-path"
import { CONNECT_AI_PATH, DASHBOARD_CONNECT_AI_PATH } from "@/lib/urls"

async function isPublishedListing(slug: string): Promise<boolean | null> {
  try {
    const { getPublicProperty } = await import("@/lib/public-pages")
    const property = await getPublicProperty(slug)
    return Boolean(property?.published)
  } catch {
    return null
  }
}

const SESSION_COOKIES = ["better-auth.session_token", "__Secure-better-auth.session_token"]
const LANDING_BOUNCE_COOKIE = "landing_bounce"

// Only checks that a session cookie exists, never validates it against the
// database: that keeps the landing static and uptime pings/crawlers from
// waking the Neon compute. A revoked session's cookie would then send every
// visit to / through /dashboard to /login forever, so the redirect leaves a
// short-lived marker and, if the user lands on /login right after, the dead
// cookie is cleared there.
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  const slug = publicListingSlug(pathname)
  if (slug) {
    const published = await isPublishedListing(slug)
    if (published === false) {
      const url = request.nextUrl.clone()
      url.pathname = "/__missing"
      const headers = new Headers(request.headers)
      headers.set(MISSING_LISTING_HEADER, "1")
      return NextResponse.rewrite(url, { request: { headers } })
    }
    return NextResponse.next()
  }

  if (pathname === "/login") {
    if (!isPageLoad(request) || !request.cookies.has(LANDING_BOUNCE_COOKIE)) return NextResponse.next()
    const response = NextResponse.next()
    response.cookies.delete(LANDING_BOUNCE_COOKIE)
    for (const name of SESSION_COOKIES) {
      response.cookies.set(name, "", { maxAge: 0, path: "/", secure: name.startsWith("__Secure-") })
    }
    return response
  }

  if (pathname.startsWith("/dashboard")) {
    const headers = new Headers(request.headers)
    headers.set(RETURN_PATH_HEADER, `${pathname}${request.nextUrl.search}`)
    return NextResponse.next({ request: { headers } })
  }

  if (pathname === CONNECT_AI_PATH) return signedInRedirect(request, DASHBOARD_CONNECT_AI_PATH)

  // /register only stores the attribution; its own page handles a signed-in visitor.
  const response = pathname === "/register" ? NextResponse.next() : signedInRedirect(request, "/dashboard")
  const source = signupSourceToRemember(
    request.nextUrl.searchParams,
    request.cookies.get(SIGNUP_SOURCE_COOKIE)?.value
  )
  if (source) response.cookies.set(SIGNUP_SOURCE_COOKIE, source, SIGNUP_SOURCE_COOKIE_OPTIONS)
  return response
}

// Next prefetches the links a page shows: if those requests counted as visits,
// prefetching / and then /login would sign out a valid session.
function isPageLoad(request: NextRequest): boolean {
  return request.headers.get("sec-fetch-dest") === "document"
}

// A stale session cookie also lands here on its way to /login, so the
// attribution is stored on both branches.
function signedInRedirect(request: NextRequest, destination: string): NextResponse {
  if (!getSessionCookie(request)) return NextResponse.next()
  const response = NextResponse.redirect(new URL(destination, request.url))
  if (isPageLoad(request)) response.cookies.set(LANDING_BOUNCE_COOKIE, "1", { maxAge: 10, httpOnly: true, path: "/" })
  return response
}

export const config = {
  matcher: ["/", "/login", "/register", "/conecta-ia", "/dashboard/:path*", "/p/:slug"],
}
