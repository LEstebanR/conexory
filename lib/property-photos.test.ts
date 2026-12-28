import { afterAll, beforeEach, describe, expect, spyOn, test } from "bun:test"
import * as blob from "@vercel/blob"
import sharp from "sharp"
import { optimizePhoto, PhotoError, storePhoto } from "./property-photos"

const put = spyOn(blob, "put")

beforeEach(() => {
  put.mockReset().mockResolvedValue({ url: "https://blob.example.com/img.jpg" } as blob.PutBlobResult)
})

afterAll(() => put.mockRestore())

const image = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: "#888" } })

const heicPhoto = () => Bun.file(new URL("./__fixtures__/display-p3-portrait.heic", import.meta.url)).bytes()

describe("optimizePhoto", () => {
  test("turns a big PNG into a JPEG that fits in 1920 px", async () => {
    const meta = await sharp(await optimizePhoto(await image(3000, 1500).png().toBuffer())).metadata()
    expect(meta).toMatchObject({ format: "jpeg", width: 1920, height: 960 })
  })

  test("doesn't enlarge a small photo", async () => {
    const meta = await sharp(await optimizePhoto(await image(400, 300).webp().toBuffer())).metadata()
    expect(meta).toMatchObject({ format: "jpeg", width: 400, height: 300 })
  })

  test("converts an iPhone HEIC upright and with its colors", async () => {
    const jpeg = await optimizePhoto(await heicPhoto())
    const data = await sharp(jpeg).raw().toBuffer()
    expect(await sharp(jpeg).metadata()).toMatchObject({ format: "jpeg", width: 96, height: 128 })
    // Display P3 (200, 60, 60) is a stronger red in sRGB; ignoring the profile would leave it at 200.
    expect(data[0]).toBeGreaterThan(210)
    expect(data[data.length - 1]).toBeGreaterThan(190)
  })

  test("rejects a damaged HEIC", async () => {
    const heic = await heicPhoto()
    await expect(optimizePhoto(heic.subarray(0, heic.length - 200))).rejects.toBeInstanceOf(PhotoError)
  })

  test.each([
    ["text", "not an image"],
    ["HTML", "<html><script>alert(1)</script></html>"],
    ["SVG", '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>'],
    ["nothing", ""],
  ])("rejects %s whatever its declared type", async (_name, content) => {
    await expect(optimizePhoto(Buffer.from(content))).rejects.toBeInstanceOf(PhotoError)
  })

  test("rejects a truncated image", async () => {
    const png = await image(400, 300).png().toBuffer()
    await expect(optimizePhoto(png.subarray(0, 60))).rejects.toBeInstanceOf(PhotoError)
  })
})

test("storePhoto saves a public JPEG under the agent's folder", async () => {
  expect(await storePhoto("u1", Buffer.from("jpeg"))).toBe("https://blob.example.com/img.jpg")
  const [name, , options] = put.mock.calls[0]
  expect(name).toMatch(/^properties\/u1\/.+\.jpg$/)
  expect(options).toMatchObject({ access: "public", contentType: "image/jpeg" })
})
