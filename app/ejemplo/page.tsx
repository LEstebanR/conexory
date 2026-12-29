import type { Metadata } from "next"
import Link from "next/link"
import PropertyView from "@/app/p/[slug]/property-view"
import TrackPageview from "@/components/track-pageview"
import TrackedLink from "@/components/tracked-link"
import { Button } from "@/components/ui/button"
import ContactGuard from "./contact-guard"
import { EXAMPLE_PROPERTY } from "./example-property"

export const metadata: Metadata = {
  title: "Propiedad de ejemplo",
  description: "Así ve tu cliente una propiedad que compartes con Conexory.",
  robots: { index: false, follow: true },
}

export default function ExamplePropertyPage() {
  return (
    <ContactGuard>
      <div className="sticky top-0 z-40 bg-ink xl:static">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <p className="text-sm leading-snug text-white">
            <span className="font-bold">Así la ve tu cliente.</span>{" "}
            <span className="text-mute">Propiedad de ejemplo.</span>
          </p>
          <Button size="sm" variant="secondary" className="h-10 shrink-0 border-0 text-sm" asChild>
            <TrackedLink href="/register" cta="register" location="example_property">
              Crear la mía
            </TrackedLink>
          </Button>
        </div>
      </div>

      <PropertyView property={EXAMPLE_PROPERTY}>
        <footer className="border-t border-hairline">
          <Link
            href="/"
            className="block px-4 py-5 text-center text-sm font-medium text-body transition-colors hover:text-ink"
          >
            Volver a Conexory
          </Link>
        </footer>
      </PropertyView>
      <TrackPageview />
    </ContactGuard>
  )
}
