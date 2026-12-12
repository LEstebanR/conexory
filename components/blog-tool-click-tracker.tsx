"use client"

import { useRouter } from "next/navigation"
import type { MouseEvent, ReactNode } from "react"
import { blogToolClickFromHref } from "@/lib/blog-cta"
import { captureClientEvent } from "@/lib/posthog-client"

function isPlainLeftClick(event: MouseEvent) {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
}

// Inline tool links come from the post's Markdown as plain <a>, which would
// unload the page before the event is sent; those are routed client-side.
export default function BlogToolClickTracker({ children }: { children: ReactNode }) {
  const router = useRouter()

  function handleClick(event: MouseEvent<HTMLDivElement>) {
    const anchor = (event.target as HTMLElement).closest("a")
    const href = anchor?.getAttribute("href")
    const click = href ? blogToolClickFromHref(href) : null
    if (!click || !href) return
    void captureClientEvent("blog_tool_clicked", click)
    if (click.location === "inline" && isPlainLeftClick(event) && !event.defaultPrevented) {
      event.preventDefault()
      router.push(href)
    }
  }

  return <div onClick={handleClick}>{children}</div>
}
