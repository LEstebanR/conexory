import { expect, spyOn, test } from "bun:test"
import sharp, { type Metadata } from "sharp"
import { heicToPng } from "./heic"

const heicPhoto = () => Bun.file(new URL("./__fixtures__/display-p3-portrait.heic", import.meta.url)).bytes()

async function withMetadata<T>(metadata: Partial<Metadata>, run: () => Promise<T>): Promise<T> {
  const spy = spyOn(sharp.prototype, "metadata").mockResolvedValue(metadata as Metadata)
  try {
    return await run()
  } finally {
    spy.mockRestore()
  }
}

test("rejects a photo with too many pixels before decoding it", async () => {
  const photo = await heicPhoto()
  const conversion = withMetadata({ width: 10_000, height: 10_000 }, () => heicToPng(photo, 1920))
  await expect(conversion).rejects.toThrow("HEIC too large to decode: 10000x10000")
})

test("fits the photo in the given side and keeps its color profile", async () => {
  const png = await sharp(await heicToPng(await heicPhoto(), 64)).metadata()
  expect(png).toMatchObject({ format: "png", width: 48, height: 64, hasProfile: true })
})

test("converts a photo without a color profile", async () => {
  const photo = await heicPhoto()
  const png = await withMetadata({ width: 96, height: 128 }, () => heicToPng(photo, 1920))
  expect(await sharp(png).metadata()).toMatchObject({ format: "png", width: 96, hasProfile: false })
})
