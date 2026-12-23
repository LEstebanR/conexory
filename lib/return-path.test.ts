import { describe, expect, test } from "bun:test"
import { safeReturnPath, withReturnPath } from "./return-path"

describe("safeReturnPath", () => {
  test("keeps internal paths with their query and hash", () => {
    expect(safeReturnPath("/dashboard/properties/abc/edit")).toBe("/dashboard/properties/abc/edit")
    expect(safeReturnPath("/dashboard?upgrade=processing#x")).toBe("/dashboard?upgrade=processing#x")
  })

  test.each([
    "https://evil.com",
    "//evil.com",
    "/\\evil.com",
    "/\t/evil.com",
    "/.//evil.com",
    "javascript:alert(1)",
    "",
    null,
    undefined,
  ])("falls back to the dashboard for %p", (value) => {
    expect(safeReturnPath(value)).toBe("/dashboard")
  })
})

describe("withReturnPath", () => {
  test("adds the encoded path", () => {
    expect(withReturnPath("/login", "/dashboard/properties/abc/edit?x=1")).toBe(
      "/login?redirect=%2Fdashboard%2Fproperties%2Fabc%2Fedit%3Fx%3D1",
    )
  })

  test("leaves the URL clean when the destination is the default or unsafe", () => {
    expect(withReturnPath("/login", "/dashboard")).toBe("/login")
    expect(withReturnPath("/register", "//evil.com")).toBe("/register")
    expect(withReturnPath("/login", null)).toBe("/login")
  })
})
