import {
  type AuthInfo,
  type InputRequiredResult,
  type McpServer,
  MissingRequiredClientCapabilityError,
  type ServerContext,
} from "@modelcontextprotocol/server"
import { z } from "zod"
import {
  createPendingPhotoCodec,
  createUploadUrl,
  MAX_UPLOAD_BYTES,
  type PendingPhoto,
  takeStagedPhoto,
} from "@/lib/mcp/photo-upload"
import {
  addedPhotoSchema,
  addPhoto,
  ADDS_PUBLIC_CONTENT,
  editUrl,
  failure,
  NOT_FOUND,
  propertyId,
  setAsCover,
  writeHandler,
} from "@/lib/mcp/write-tools"
import { hasProAccess, photoLimit } from "@/lib/plans"
import { findOwnedProperty, photoLimitReached } from "@/lib/services/properties"

export const FILES_EXTENSION = "io.modelcontextprotocol/files"

const FILES_REVISION = "2026-07-28"
const CLIENT_CAPABILITIES = "io.modelcontextprotocol/clientCapabilities"
const UPLOAD_CAPABILITY = { extensions: { [FILES_EXTENSION]: { upload: {} } } }
const PHOTO_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "image/gif",
  "image/tiff",
  "image/avif",
]
// What Claude declares when it can't tell the type; the bytes are checked on arrival.
const UNKNOWN_TYPE = "application/octet-stream"

// Clients on earlier revisions can't fill in a file argument, so they never see the tool.
export function fileUploadsEnabledFor(req: Request): boolean {
  if ((req.headers.get("mcp-protocol-version") ?? "") < FILES_REVISION) return false
  const userId = (req as Request & { auth?: AuthInfo }).auth?.extra?.userId
  const testUsers = (process.env.MCP_FILE_UPLOAD_TEST_USERS ?? "").split(",").map((id) => id.trim())
  return typeof userId === "string" && userId !== "" && testUsers.includes(userId)
}

const fileSchema = z
  .object({
    id: z.string().min(1).max(128),
    name: z.string().max(300).optional(),
    mimeType: z.string().max(100),
    size: z.number().int().min(0),
  })
  .meta({ "x-mcp-file": { accept: PHOTO_TYPES, maxSize: MAX_UPLOAD_BYTES } })
  .describe("Imagen adjuntada por el agente en el chat")

function declaresUploads(ctx: ServerContext): boolean {
  const envelope = ctx.mcpReq.envelope as Record<string, unknown> | undefined
  const capabilities = envelope?.[CLIENT_CAPABILITIES] as { extensions?: Record<string, unknown> } | undefined
  const files = capabilities?.extensions?.[FILES_EXTENSION] as { upload?: unknown } | undefined
  return Boolean(files?.upload)
}

async function requestUpload(userId: string, photo: PendingPhoto, ctx: ServerContext): Promise<InputRequiredResult> {
  return {
    resultType: "input_required",
    requestState: await createPendingPhotoCodec().mint(photo, ctx),
    _meta: {
      [FILES_EXTENSION]: {
        uploads: [
          {
            fileId: photo.fileId,
            url: await createUploadUrl({ uploadId: photo.uploadId, userId, size: photo.size }),
            headers: { "Content-Type": UNKNOWN_TYPE },
            credentials: "omit",
          },
        ],
      },
    },
  }
}

// Called twice per photo: the first call answers where to send the file, and the
// second one, with the signed state, adds it to the gallery.
export function registerPhotoTool(server: McpServer) {
  server.registerTool(
    "attach_property_photo",
    {
      title: "Agregar una foto adjunta a una propiedad",
      description:
        "Agrega a la galería de una propiedad una imagen que el agente adjuntó en el chat, sin quitar las que ya " +
        "tiene ni cambiar si está publicada u oculta. Con setAsCover queda de portada y las demás pasan a los " +
        `puestos siguientes. Recibe una foto por llamada, de máximo ${MAX_UPLOAD_BYTES / 1_000_000} MB; las más ` +
        "pesadas se suben desde Conexory (editUrl). Si la propiedad está publicada, la foto se ve de inmediato en su " +
        "página pública. Devuelve cuántas fotos tiene y cuántas más permite el plan.",
      inputSchema: z.object({ propertyId, file: fileSchema, setAsCover }),
      outputSchema: addedPhotoSchema,
      annotations: ADDS_PUBLIC_CONTENT,
    },
    writeHandler("attach_property_photo", async (actor, { propertyId, file, setAsCover = false }, ctx) => {
      const property = await findOwnedProperty(actor.id, propertyId)
      if (!property) return failure(NOT_FOUND)

      const pending = ctx.mcpReq.requestState<PendingPhoto>()
      if (pending) {
        const sameCall =
          pending.propertyId === propertyId &&
          pending.fileId === file.id &&
          pending.size === file.size &&
          pending.setAsCover === setAsCover
        if (!sameCall) return failure("Los datos cambiaron mientras se subía la foto, así que no se agregó.")
        const ticket = { uploadId: pending.uploadId, userId: actor.id, size: pending.size }
        return addPhoto(actor, property, () => takeStagedPhoto(ticket), setAsCover)
      }

      if (!declaresUploads(ctx)) {
        throw new MissingRequiredClientCapabilityError(
          { requiredCapabilities: UPLOAD_CAPABILITY },
          "Esta app no puede enviar archivos a Conexory, así que la foto no se agregó.",
        )
      }
      const extra = { editUrl: editUrl(propertyId) }
      if (!file.mimeType.startsWith("image/") && file.mimeType !== UNKNOWN_TYPE) {
        return failure("El archivo adjunto no es una imagen.", extra)
      }
      if (file.size === 0) return failure("El archivo adjunto está vacío.", extra)
      if (file.size > MAX_UPLOAD_BYTES) {
        return failure(
          `La foto pesa más de ${MAX_UPLOAD_BYTES / 1_000_000} MB. Se puede subir desde Conexory con editUrl.`,
          extra,
        )
      }
      const limit = photoLimit(hasProAccess(actor))
      if (property.images.length >= limit) return failure(photoLimitReached(limit).error, extra)

      const photo = { uploadId: crypto.randomUUID(), propertyId, fileId: file.id, size: file.size, setAsCover }
      return requestUpload(actor.id, photo, ctx)
    }),
  )
}
