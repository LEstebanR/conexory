import { describe, expect, test } from "bun:test"
import {
  PUBLIC_FLYER_MAX_BODY_BYTES,
  PUBLIC_FLYER_MAX_PHOTO_BYTES,
  PUBLIC_FLYER_TEMPLATE_IDS,
  flyerPhotoLimit,
  publicFlyerPhotoBudget,
} from "./flyer-options"

describe("publicFlyerPhotoBudget", () => {
  test("keeps the per-photo cap when there are few photos", () => {
    expect(publicFlyerPhotoBudget(0)).toBe(PUBLIC_FLYER_MAX_PHOTO_BYTES)
    expect(publicFlyerPhotoBudget(1)).toBe(PUBLIC_FLYER_MAX_PHOTO_BYTES)
  })

  test("fits every public template's photos in one request with room for the form", () => {
    for (const template of PUBLIC_FLYER_TEMPLATE_IDS) {
      const count = flyerPhotoLimit(template)
      expect(publicFlyerPhotoBudget(count) * count).toBeLessThan(PUBLIC_FLYER_MAX_BODY_BYTES)
    }
  })

  test("splits the body limit when the per-photo cap would overflow it", () => {
    expect(publicFlyerPhotoBudget(4)).toBeLessThan(PUBLIC_FLYER_MAX_PHOTO_BYTES)
  })
})
