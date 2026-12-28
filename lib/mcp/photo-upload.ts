import crypto from "node:crypto"
import { createRequestStateCodec, type ServerContext } from "@modelcontextprotocol/server"
import { del, get, put } from "@vercel/blob"
import { jwtVerify, SignJWT } from "jose"
import { z } from "zod"
import { assertPhotoFormat, PhotoError } from "@/lib/property-photos"
import { reportError } from "@/lib/report-error"
import { getAppUrl } from "@/lib/urls"

// Claude uploads straight to our own function, and Vercel rejects bodies over
// 4.5 MB before it runs, so a bigger photo must be refused in the first call.
export const MAX_UPLOAD_BYTES = 4_500_000
export const UPLOAD_PATH = "/api/mcp/uploads"

// Claude asks for upload URLs that stay valid for at least 20 minutes.
const TTL_SECONDS = 30 * 60
const TICKET_AUDIENCE = "mcp-photo-upload"

const ticketSchema = z.object({
  uploadId: z.uuid(),
  userId: z.string().min(1),
  size: z.number().int().positive().max(MAX_UPLOAD_BYTES),
})

export type UploadTicket = z.infer<typeof ticketSchema>

// What the first tools/call accepted. The second one must repeat it, so a
// signed state can't be reused to put the photo somewhere else.
export type PendingPhoto = {
  uploadId: string
  propertyId: string
  fileId: string
  size: number
  setAsCover: boolean
}

// One key per purpose, so a signature made here is never valid as another one
// that also comes from BETTER_AUTH_SECRET.
function signingKey(purpose: string): Uint8Array {
  const secret = process.env.BETTER_AUTH_SECRET
  if (!secret) throw new Error("BETTER_AUTH_SECRET is not set")
  return crypto.createHmac("sha256", secret).update(purpose).digest()
}

export async function createUploadUrl(ticket: UploadTicket): Promise<string> {
  const token = await new SignJWT(ticketSchema.parse(ticket))
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(TICKET_AUDIENCE)
    .setExpirationTime(`${TTL_SECONDS}s`)
    .sign(signingKey("mcp-photo-upload-url"))
  return `${getAppUrl()}${UPLOAD_PATH}/${token}`
}

export async function verifyUploadTicket(token: string): Promise<UploadTicket | null> {
  const key = signingKey("mcp-photo-upload-url")
  try {
    const { payload } = await jwtVerify(token, key, {
      algorithms: ["HS256"],
      audience: TICKET_AUDIENCE,
      requiredClaims: ["exp"],
    })
    return ticketSchema.parse(payload)
  } catch {
    return null
  }
}

export function createPendingPhotoCodec() {
  return createRequestStateCodec<PendingPhoto>({
    key: signingKey("mcp-photo-request-state"),
    ttlSeconds: TTL_SECONDS,
    bind: (ctx: ServerContext) => {
      const { extra, clientId } = ctx.http?.authInfo ?? {}
      if (typeof extra?.userId !== "string") throw new Error("MCP request without an authenticated user")
      return JSON.stringify([extra.userId, clientId])
    },
  })
}

export function stagedPhotoPath({ userId, uploadId }: Pick<UploadTicket, "userId" | "uploadId">): string {
  return `mcp-uploads/${userId}/${uploadId}`
}

// Kept as received: compressing here and again when it joins the gallery would
// lose quality twice. Overwriting lets Claude repeat a PUT whose answer was lost.
export async function stagePhoto(ticket: UploadTicket, bytes: Buffer): Promise<void> {
  await assertPhotoFormat(bytes)
  await put(stagedPhotoPath(ticket), bytes, {
    access: "public",
    contentType: "application/octet-stream",
    allowOverwrite: true,
    // Photos that are uploaded but never added to a property delete themselves.
    ttlDays: 1,
  })
}

// Removed as soon as it's read, so repeating the call can't add the photo twice.
export async function takeStagedPhoto(ticket: UploadTicket): Promise<Buffer> {
  const path = stagedPhotoPath(ticket)
  const staged = await get(path, { access: "public", useCache: false })
  if (staged?.statusCode !== 200 || staged.blob.size !== ticket.size) {
    throw new PhotoError(
      "La foto no llegó a Conexory o ya se había agregado. Revisa las fotos de la propiedad antes de enviarla de nuevo.",
    )
  }
  const bytes = Buffer.from(await new Response(staged.stream).arrayBuffer())
  await del(path).catch((error) => reportError("Staged MCP photo not deleted", error, { userId: ticket.userId }))
  return bytes
}
