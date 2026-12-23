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

describe("optimizePhoto", () => {
  test("turns a big PNG into a JPEG that fits in 1920 px", async () => {
    const meta = await sharp(await optimizePhoto(await image(3000, 1500).png().toBuffer())).metadata()
    expect(meta).toMatchObject({ format: "jpeg", width: 1920, height: 960 })
  })

  test("doesn't enlarge a small photo", async () => {
    const meta = await sharp(await optimizePhoto(await image(400, 300).webp().toBuffer())).metadata()
    expect(meta).toMatchObject({ format: "jpeg", width: 400, height: 300 })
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
