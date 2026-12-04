import { describe, expect, test } from "bun:test"
import { buildRobots, noindexHeaders } from "./indexing"

const SITEMAP = "https://conexory.com/sitemap.xml"

describe("buildRobots", () => {
  test("production allows the public site and publishes the sitemap", () => {
    expect(buildRobots("production", SITEMAP)).toEqual({
      rules: [{ userAgent: "*", allow: "/", disallow: ["/dashboard", "/admin", "/api/"] }],
      sitemap: SITEMAP,
    })
  })

  test("preview, development and a missing env disallow the whole host", () => {
    for (const env of ["preview", "development", "", undefined]) {
      expect(buildRobots(env, SITEMAP)).toEqual({
        rules: { userAgent: "*", disallow: "/" },
      })
    }
  })
})

describe("noindexHeaders", () => {
  test("production adds no robots header", () => {
    expect(noindexHeaders("production")).toEqual([])
  })

  test("every other deploy sends noindex on all paths", () => {
    const expected = [
      {
        source: "/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ]
    for (const env of ["preview", "development", "", undefined]) {
      expect(noindexHeaders(env)).toEqual(expected)
    }
  })
})
