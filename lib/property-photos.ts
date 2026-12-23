import { put } from "@vercel/blob"
import sharp from "sharp"

export const MAX_PHOTO_BYTES = 20 * 1024 * 1024

const PHOTO_FORMATS = new Set(["jpeg", "png", "webp", "heif", "gif", "tiff"])

// Its message is shown to the agent.
export class PhotoError extends Error {}

// Reads the format from the bytes, never from the declared MIME type.
export async function optimizePhoto(bytes: Uint8Array): Promise<Buffer> {
  try {
    const { format } = await sharp(bytes).metadata()
    if (!PHOTO_FORMATS.has(format)) throw new Error(`unsupported format: ${format}`)
    // JPEG (not WebP): WhatsApp and other OG consumers don't render WebP
    // previews, and these photos exist to be shared over WhatsApp.
    // `.rotate()` bakes in EXIF orientation so portrait phone photos aren't
    // displayed sideways.
    return await sharp(bytes)
      .rotate()
      .resize({ width: 1920, height: 1920, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer()
  } catch (cause) {
    throw new PhotoError("No pudimos leer esa imagen. Usa una foto en JPG, PNG o WebP.", { cause })
  }
}

export async function storePhoto(userId: string, jpeg: Buffer): Promise<string> {
  const filename = `properties/${userId}/${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`
  const blob = await put(filename, jpeg, { access: "public", contentType: "image/jpeg" })
  return blob.url
}
