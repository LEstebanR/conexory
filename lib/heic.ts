import { crc32, deflateSync } from "node:zlib"
import sharp from "sharp"

// An iPhone's 48 MP photo fits; decoding takes 4 bytes of memory per pixel.
const MAX_PIXELS = 50_000_000
const PNG_HEADER_BYTES = 33

function pngChunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data])
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const checksum = Buffer.alloc(4)
  checksum.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, checksum])
}

// sharp can't read a color profile for raw pixels. Without it, iPhone photos
// (Display P3) would come out with dull colors, so it travels inside the PNG.
function embedProfile(png: Buffer, icc: Buffer): Buffer {
  const profile = pngChunk("iCCP", Buffer.concat([Buffer.from("icc\0\0", "latin1"), deflateSync(icc)]))
  return Buffer.concat([png.subarray(0, PNG_HEADER_BYTES), profile, png.subarray(PNG_HEADER_BYTES)])
}

// sharp's prebuilt binaries read the metadata of HEIC photos but can't decode them.
// Returns an upright PNG that fits in `maxSide`.
export async function heicToPng(bytes: Uint8Array, maxSide: number): Promise<Buffer> {
  const { width, height, icc } = await sharp(bytes).metadata()
  if (width * height > MAX_PIXELS) throw new Error(`HEIC too large to decode: ${width}x${height}`)

  const { default: decode } = await import("heic-decode")
  const image = await decode({ buffer: bytes })
  const png = await sharp(image.data, { raw: { width: image.width, height: image.height, channels: 4 } })
    .removeAlpha()
    .resize({ width: maxSide, height: maxSide, fit: "inside", withoutEnlargement: true })
    .png({ compressionLevel: 1 })
    .toBuffer()
  return icc ? embedProfile(png, icc) : png
}
