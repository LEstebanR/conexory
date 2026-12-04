import { describe, expect, test } from "bun:test"
import { PublicFlyerSchema, publicFlyerInclude } from "./public-flyer"

const valid = {
  template: "clasica",
  title: "Apartamento con vista",
  type: "apartment",
  transactionType: "sale",
  price: "650000000",
  city: "Medellín",
}

describe("PublicFlyerSchema", () => {
  test("accepts the minimum fields and normalizes optional ones", () => {
    const parsed = PublicFlyerSchema.parse({ ...valid, neighborhood: " ", bedrooms: "", phone: "" })
    expect(parsed).toMatchObject({
      price: 650000000,
      neighborhood: null,
      bedrooms: null,
      bathrooms: null,
      area: null,
      gatedCommunity: false,
      description: null,
      highlight: null,
      phone: null,
    })
  })

  test("parses numbers, the checkbox and a formatted phone", () => {
    const parsed = PublicFlyerSchema.parse({
      ...valid,
      area: "85.5",
      bedrooms: "3",
      parking: "1",
      gatedCommunity: "on",
      phone: "300 123 4567",
    })
    expect(parsed).toMatchObject({ area: 85.5, bedrooms: 3, parking: 1, gatedCommunity: true, phone: "3001234567" })
  })

  test("only offers the public templates", () => {
    expect(PublicFlyerSchema.safeParse({ ...valid, template: "brutalist" }).success).toBe(false)
  })

  test("rejects a price with separators and an invalid phone", () => {
    expect(PublicFlyerSchema.safeParse({ ...valid, price: "650.000.000" }).success).toBe(false)
    expect(PublicFlyerSchema.safeParse({ ...valid, phone: "12" }).success).toBe(false)
  })

  test("drops an invalid accent color instead of failing", () => {
    expect(PublicFlyerSchema.parse({ ...valid, accentColor: "red" }).accentColor).toBeUndefined()
    expect(PublicFlyerSchema.parse({ ...valid, accentColor: "#123abc" }).accentColor).toBe("#123abc")
  })
})

describe("publicFlyerInclude", () => {
  test("adds description and contact only when they were filled in", () => {
    expect(publicFlyerInclude({ description: null, phone: null })).toEqual(["precio", "caracteristicas"])
    expect(publicFlyerInclude({ description: "x", phone: "3001234567" })).toEqual([
      "precio",
      "caracteristicas",
      "descripcion",
      "contacto",
    ])
  })
})
