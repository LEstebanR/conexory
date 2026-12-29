"use client"

import { useEffect } from "react"
import { capturePageview } from "@/lib/posthog-client"
import { whenPageIsIdle } from "@/lib/when-page-is-idle"

// Pageviews are opt-in per route (capture_pageview stays off globally) so only
// the funnel pages pay for a proxied request.
export default function TrackPageview({ linkSignup = false }: { linkSignup?: boolean }) {
  useEffect(() => {
    // The signup form needs the anonymous id before it's submitted; elsewhere the
    // SDK, heavier than the page itself, waits for the page to finish loading.
    if (linkSignup) {
      void capturePageview({ linkSignup })
      return
    }
    return whenPageIsIdle(() => void capturePageview())
  }, [linkSignup])
  return null
}
