import type { Metadata } from "next"
import { metadata as notFoundMetadata } from "@/app/p/[slug]/not-found"
import { ListingUnavailable } from "@/components/not-found-shell"

export const metadata: Metadata = { ...notFoundMetadata, robots: { index: false, follow: false } }

// Never linked: the proxy rewrites missing listings here and answers with a 404.
export default function MissingListingPage() {
  return <ListingUnavailable />
}
