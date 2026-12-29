"use client"

import type { MouseEvent, ReactNode } from "react"
import { toast } from "sonner"

const CONTACT_LINKS = 'a[href^="https://wa.me/"], a[href^="tel:"], a[href^="mailto:"]'

// The example's agent doesn't exist: explain what each contact button does instead of opening it.
export default function ContactGuard({ children }: { children: ReactNode }) {
  function explainContact(event: MouseEvent) {
    if (!(event.target as Element).closest(CONTACT_LINKS)) return
    event.preventDefault()
    event.stopPropagation()
    toast("Esta es una propiedad de ejemplo", {
      id: "example-contact",
      description: "En las tuyas, tu cliente te contacta directo desde este botón.",
    })
  }

  return <div onClickCapture={explainContact}>{children}</div>
}
