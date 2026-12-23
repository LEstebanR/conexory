import { describe, expect, test } from "bun:test"
import { PROPERTY_CARDS_HTML } from "./property-cards-widget"

const script = PROPERTY_CARDS_HTML.match(/<script>([\s\S]*)<\/script>/)?.[1] ?? ""

describe("PROPERTY_CARDS_HTML", () => {
  test("has a script that parses", () => {
    expect(script).not.toBe("")
    expect(() => new Function(script)).not.toThrow()
  })

  test("doesn't load anything external: the chat app's sandbox would block it", () => {
    expect(PROPERTY_CARDS_HTML).not.toMatch(/<(script|link|img|iframe)[^>]+(src|href)=/)
    expect(PROPERTY_CARDS_HTML).not.toContain("@import")
  })

  test("never writes property data as HTML", () => {
    expect(script).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(/)
  })
})
