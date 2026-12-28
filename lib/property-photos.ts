import { put } from "@vercel/blob"
import sharp, { type Metadata } from "sharp"
import { heicToPng } from "@/lib/heic"

export const MAX_PHOTO_BYTES = 20 * 1024 * 1024

const MAX_SIDE = 1920

const PHOTO_FORMATS = new Set(["jpeg", "png", "webp", "heif", "gif", "tiff"])

// Its message is shown to the agent.
export class PhotoError extends Error {}

function unreadablePhoto(cause: unknown): PhotoError {
  return new PhotoError("No pudimos leer esa imagen. Usa una foto en JPG, PNG o WebP.", { cause })
}

// Reads the format from the bytes, never from the declared MIME type.
export async function assertPhotoFormat(bytes: Uint8Array): Promise<Metadata> {
  try {
    const metadata = await sharp(bytes).metadata()
    if (!PHOTO_FORMATS.has(metadata.format)) throw new Error(`unsupported format: ${metadata.format}`)
    return metadata
  } catch (cause) {
    throw unreadablePhoto(cause)
  }
}

export async function optimizePhoto(bytes: Uint8Array): Promise<Buffer> {
  const { compression } = await assertPhotoFormat(bytes)
  try {
    const source = compression === "hevc" ? await heicToPng(bytes, MAX_SIDE) : bytes
    // JPEG (not WebP): WhatsApp and other OG consumers don't render WebP
    // previews, and these photos exist to be shared over WhatsApp.
    // `.rotate()` bakes in EXIF orientation so portrait phone photos aren't
    // displayed sideways.
    return await sharp(source)
      .rotate()
      .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer()
  } catch (cause) {
    throw unreadablePhoto(cause)
  }
}

export async function storePhoto(userId: string, jpeg: Buffer): Promise<string> {
  const filename = `properties/${userId}/${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`
  const blob = await put(filename, jpeg, { access: "public", contentType: "image/jpeg" })
  return blob.url
}
