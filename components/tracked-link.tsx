"use client"

import Link from "next/link"
import type { ComponentProps } from "react"
import { captureClientEvent, type CtaLocation, type LandingCta } from "@/lib/posthog-client"

type TrackedLinkProps = ComponentProps<typeof Link> & {
  cta: LandingCta
  location: CtaLocation
}

export default function TrackedLink({ cta, location, onClick, ...props }: TrackedLinkProps) {
  return (
    <Link
      {...props}
      onClick={(event) => {
        onClick?.(event)
        void captureClientEvent("landing_cta_clicked", { cta, location })
      }}
    />
  )
}
