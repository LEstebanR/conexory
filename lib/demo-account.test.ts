import { describe, expect, test } from "bun:test"
import { existsSync } from "node:fs"
import { getCitiesForDepartamento } from "@/lib/colombia"
import { DEMO_PROPERTIES, demoAccountProblem, isDemoAccount, type DemoCandidate } from "@/lib/demo-account"
import { PropertySchema } from "@/lib/validations/property"

const emptyAccount: DemoCandidate = { role: "user", hasPassword: true, hasSubscription: false, propertyCount: 0 }

describe("demoAccountProblem", () => {
  test("accepts an empty account the first time and the marked one afterwards", () => {
    expect(demoAccountProblem(emptyAccount)).toBeNull()
    expect(demoAccountProblem({ ...emptyAccount, role: "demo", propertyCount: 8 })).toBeNull()
  })

  test.each([
    ["a missing account", null],
    ["an agent with properties", { ...emptyAccount, propertyCount: 1 }],
    ["an admin", { ...emptyAccount, role: "admin" }],
    ["a subscriber", { ...emptyAccount, hasSubscription: true }],
    ["a subscriber marked as demo", { ...emptyAccount, role: "demo", hasSubscription: true }],
    ["an account without password", { ...emptyAccount, hasPassword: false }],
  ])("refuses %s", (_, candidate) => {
    expect(demoAccountProblem(candidate)).toBeString()
  })
})

test("isDemoAccount only matches the demo role", () => {
  expect(isDemoAccount({ role: "demo" })).toBe(true)
  expect(isDemoAccount({ role: "user" })).toBe(false)
})

describe("DEMO_PROPERTIES", () => {
  test("are valid listings with existing photos and unique slugs", () => {
    for (const { input, photos } of DEMO_PROPERTIES) {
      expect(PropertySchema.safeParse({ ...input, images: photos }).success).toBe(true)
      expect(photos.length).toBeGreaterThan(0)
      for (const photo of photos) expect(existsSync(`public/marketing/listing/${photo}.jpg`)).toBe(true)
      expect(getCitiesForDepartamento(input.state)).toContain(input.city)
    }
    expect(new Set(DEMO_PROPERTIES.map((p) => p.slug)).size).toBe(DEMO_PROPERTIES.length)
  })

  test("have the listings that the ChatGPT review cases ask for", () => {
    const published = DEMO_PROPERTIES.filter((p) => p.published).map((p) => p.input)
    const houses = published.filter((p) => p.type === "house" && p.city === "Envigado")
    expect(houses).toHaveLength(1)
    expect(houses[0]).toMatchObject({ transactionType: "sale" })
    expect(houses[0].price).not.toBe("620000000")
    expect(published.filter((p) => p.type === "apartment" && p.neighborhood === "Chapinero")).toHaveLength(1)
    expect(DEMO_PROPERTIES.some((p) => p.input.neighborhood === "Laureles")).toBe(false)
  })

  test("mix published and hidden listings of several types and cities", () => {
    expect(new Set(DEMO_PROPERTIES.map((p) => p.published)).size).toBe(2)
    expect(new Set(DEMO_PROPERTIES.map((p) => p.input.type)).size).toBeGreaterThan(2)
    expect(new Set(DEMO_PROPERTIES.map((p) => p.input.city)).size).toBeGreaterThan(2)
  })
})
