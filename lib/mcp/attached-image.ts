import { z } from "zod"
import { MAX_PHOTO_BYTES, PhotoError } from "@/lib/property-photos"
import { reportError } from "@/lib/report-error"

const ALLOWED_HOST = "oaiusercontent.com"
const TIMEOUT_MS = 20_000

const UNAVAILABLE = "No pudimos descargar la imagen del chat. Pídele al agente que la adjunte de nuevo."
const TOO_BIG = `La imagen pesa más de ${MAX_PHOTO_BYTES / 1024 / 1024} MB. Pídele al agente una más liviana.`

// The file object ChatGPT fills in for the inputs listed in _meta["openai/fileParams"].
// It rejects the tool unless all four are declared and only the first two are required.
export const attachedImageSchema = z.object({
  download_url: z.string().max(4000),
  file_id: z.string().max(300),
  mime_type: z.string().max(100).optional(),
  file_name: z.string().max(300).optional(),
})

export type AttachedImage = z.infer<typeof attachedImageSchema>

// The URL is a tool argument, so a model or another client can put anything in it.
// Only ChatGPT's file host is fetched, which rules out requests to internal addresses.
function allowedUrl(value: string): URL | null {
  if (!URL.canParse(value)) return null
  const url = new URL(value)
  const hostAllowed = url.hostname === ALLOWED_HOST || url.hostname.endsWith(`.${ALLOWED_HOST}`)
  return url.protocol === "https:" && !url.port && !url.username && !url.password && hostAllowed ? url : null
}

function isImageOrUnknown(contentType: string | null | undefined): boolean {
  return !contentType || contentType.startsWith("image/") || contentType.startsWith("application/octet-stream")
}

// Content-Length can be missing or wrong, so the limit is enforced while reading.
async function readUpTo(body: ReadableStream<Uint8Array>, maxBytes: number): Promise<Buffer> {
  const chunks: Uint8Array[] = []
  let size = 0
  for await (const chunk of body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.byteLength
    if (size > maxBytes) throw new PhotoError(TOO_BIG)
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

export async function downloadAttachedImage(image: AttachedImage): Promise<Buffer> {
  const url = allowedUrl(image.download_url)
  if (!url) {
    // Only the host: the rest of the URL is a credential to the agent's file.
    const host = URL.canParse(image.download_url) ? new URL(image.download_url).hostname : "invalid URL"
    await reportError("MCP attached image from a host that isn't allowed", undefined, { host })
    throw new PhotoError(
      "Solo podemos recibir imágenes adjuntas en el chat de ChatGPT, no links. Comparte editUrl para subirla desde Conexory.",
    )
  }
  if (!isImageOrUnknown(image.mime_type)) throw new PhotoError("El archivo adjunto no es una imagen.")

  try {
    const res = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(TIMEOUT_MS) })
    if (!res.ok || !res.body) throw new Error(`download answered ${res.status}`)
    if (!isImageOrUnknown(res.headers.get("content-type"))) throw new PhotoError("El archivo adjunto no es una imagen.")
    if (Number(res.headers.get("content-length")) > MAX_PHOTO_BYTES) throw new PhotoError(TOO_BIG)
    return await readUpTo(res.body, MAX_PHOTO_BYTES)
  } catch (error) {
    if (error instanceof PhotoError) throw error
    const reason = error instanceof Error ? error.name : "unknown"
    await reportError("MCP attached image download failed", undefined, { host: url.hostname, reason })
    throw new PhotoError(UNAVAILABLE)
  }
}
