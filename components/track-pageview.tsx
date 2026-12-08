"use client"

import { useEffect } from "react"
import { capturePageview } from "@/lib/posthog-client"

// Pageviews are opt-in per route (capture_pageview stays off globally) so only
// the funnel pages pay for a proxied request.
export default function TrackPageview({ linkSignup = false }: { linkSignup?: boolean }) {
  useEffect(() => {
    void capturePageview({ linkSignup })
  }, [linkSignup])
  return null
}
