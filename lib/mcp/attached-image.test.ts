import { afterAll, beforeEach, describe, expect, spyOn, test } from "bun:test"
import { MAX_PHOTO_BYTES } from "@/lib/property-photos"
import * as reporting from "@/lib/report-error"
import { downloadAttachedImage } from "./attached-image"

const fetchSpy = spyOn(globalThis, "fetch")
const reportError = spyOn(reporting, "reportError").mockImplementation(() => Promise.resolve())

afterAll(() => {
  fetchSpy.mockRestore()
  reportError.mockRestore()
})

beforeEach(() => {
  fetchSpy.mockReset()
  reportError.mockClear()
})

const URL_OK = "https://files.oaiusercontent.com/file-abc?sig=secret"
const attached = (over: Record<string, string> = {}) => ({ download_url: URL_OK, file_id: "file_1", ...over })
const respond = (body: BodyInit | null, init?: ResponseInit) => fetchSpy.mockResolvedValue(new Response(body, init))

describe("downloadAttachedImage", () => {
  test("downloads the attached image without following redirects", async () => {
    respond("bytes", { headers: { "content-type": "image/png" } })

    expect((await downloadAttachedImage(attached({ mime_type: "image/png" }))).toString()).toBe("bytes")
    const [url, init] = fetchSpy.mock.calls[0]
    expect(String(url)).toBe(URL_OK)
    expect(init?.redirect).toBe("error")
    expect(init?.signal).toBeInstanceOf(AbortSignal)
  })

  test.each([
    "http://files.oaiusercontent.com/a",
    "https://files.oaiusercontent.com:8443/a",
    "https://user:pass@files.oaiusercontent.com/a",
    "https://oaiusercontent.com.evil.com/a",
    "https://eviloaiusercontent.com/a",
    "https://169.254.169.254/latest/meta-data",
    "https://localhost/a",
    "https://[::1]/a",
    "file:///etc/passwd",
    "file_abc123",
  ])("never requests %s", async (download_url) => {
    await expect(downloadAttachedImage(attached({ download_url }))).rejects.toThrow("adjuntas en el chat")
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  test("reports a rejected host without the rest of the URL", async () => {
    await downloadAttachedImage(attached({ download_url: "https://other.example/x?sig=secret" })).catch(() => {})
    expect(reportError.mock.calls[0][2]).toEqual({ host: "other.example" })
    expect(JSON.stringify(reportError.mock.calls)).not.toContain("secret")
  })

  test("rejects a declared type that isn't an image before downloading", async () => {
    await expect(downloadAttachedImage(attached({ mime_type: "application/pdf" }))).rejects.toThrow("no es una imagen")
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  test("rejects a response that isn't an image", async () => {
    respond("<html>", { headers: { "content-type": "text/html" } })
    await expect(downloadAttachedImage(attached())).rejects.toThrow("no es una imagen")
  })

  test("rejects a file announced as too big", async () => {
    respond("x", { headers: { "content-type": "image/png", "content-length": String(MAX_PHOTO_BYTES + 1) } })
    await expect(downloadAttachedImage(attached())).rejects.toThrow("20 MB")
  })

  test("stops reading a file that is bigger than announced", async () => {
    const chunk = new Uint8Array(5 * 1024 * 1024)
    let sent = 0
    respond(
      new ReadableStream({
        pull(controller) {
          sent++
          controller.enqueue(chunk)
        },
      }),
      { headers: { "content-type": "image/png" } },
    )
    await expect(downloadAttachedImage(attached())).rejects.toThrow("20 MB")
    expect(sent).toBeLessThan(8)
  })

  test("asks to attach it again when the link expired or the download fails", async () => {
    respond("gone", { status: 403 })
    await expect(downloadAttachedImage(attached())).rejects.toThrow("adjunte de nuevo")

    fetchSpy.mockRejectedValue(new TypeError(`failed: ${URL_OK}`))
    await expect(downloadAttachedImage(attached())).rejects.toThrow("adjunte de nuevo")
    expect(JSON.stringify(reportError.mock.calls)).not.toContain("secret")
  })
})
