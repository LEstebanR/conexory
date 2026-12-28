import { afterAll, beforeAll, beforeEach, expect, spyOn, test } from "bun:test"
import * as blob from "@vercel/blob"
import sharp from "sharp"
import { createUploadUrl, stagedPhotoPath } from "@/lib/mcp/photo-upload"
import * as reporting from "@/lib/report-error"
import { PUT } from "./route"

const put = spyOn(blob, "put")
const reportError = spyOn(reporting, "reportError").mockImplementation(() => Promise.resolve())
const realSecret = process.env.BETTER_AUTH_SECRET
const uploadId = crypto.randomUUID()
let photo: Buffer

beforeAll(async () => {
  process.env.BETTER_AUTH_SECRET = "test-secret"
  photo = await sharp({ create: { width: 40, height: 30, channels: 3, background: "#888" } }).png().toBuffer()
})

beforeEach(() => {
  put.mockReset().mockResolvedValue({ url: "https://blob.example.com/staged" } as blob.PutBlobResult)
  reportError.mockClear()
})

afterAll(() => {
  put.mockRestore()
  reportError.mockRestore()
  if (realSecret === undefined) delete process.env.BETTER_AUTH_SECRET
  else process.env.BETTER_AUTH_SECRET = realSecret
})

async function upload(body: Buffer | null, size = body?.length ?? 1, token?: string) {
  const url = await createUploadUrl({ uploadId, userId: "u1", size })
  const request = new Request(url, { method: "PUT", body: body && new Uint8Array(body) })
  return PUT(request, { params: Promise.resolve({ token: token ?? url.split("/").at(-1)! }) })
}

test("stages the photo untouched under the upload's own path", async () => {
  expect((await upload(photo)).status).toBe(204)
  const [path, bytes, options] = put.mock.calls[0]
  expect(path).toBe(stagedPhotoPath({ userId: "u1", uploadId }))
  expect(Buffer.compare(bytes as Buffer, photo)).toBe(0)
  expect(options).toMatchObject({ allowOverwrite: true, ttlDays: 1, contentType: "application/octet-stream" })
})

test("rejects an invalid URL before storing anything", async () => {
  expect((await upload(photo, photo.length, "garbage")).status).toBe(403)
  expect(put).not.toHaveBeenCalled()
})

test("rejects a body that is shorter, longer or missing", async () => {
  expect((await upload(photo, photo.length + 1)).status).toBe(400)
  expect((await upload(photo, photo.length - 1)).status).toBe(400)
  expect((await upload(null)).status).toBe(400)
  expect(put).not.toHaveBeenCalled()
})

test("rejects a file that isn't a photo", async () => {
  expect((await upload(Buffer.from("<html></html>"))).status).toBe(415)
  expect(put).not.toHaveBeenCalled()
})

test("answers an error, never 2xx, when the photo wasn't stored", async () => {
  put.mockRejectedValue(new Error("blob down"))
  expect((await upload(photo)).status).toBe(500)
  expect(reportError).toHaveBeenCalledTimes(1)
})
