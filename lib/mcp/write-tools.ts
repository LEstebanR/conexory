import {
  type CallToolResult,
  type InputRequiredResult,
  type McpServer,
  ProtocolError,
  type ServerContext,
} from "@modelcontextprotocol/server"
import { z } from "zod"
import { attachedImageSchema, downloadAttachedImage } from "@/lib/mcp/attached-image"
import { userIdFromContext } from "@/lib/mcp/tools"
import { MCP_WRITE_SCOPE } from "@/lib/oauth"
import { hasProAccess, propertyLimit } from "@/lib/plans"
import {
  PROPERTY_TYPE_IDS,
  PROPERTY_TYPE_LABELS,
  TRANSACTION_TYPE_IDS,
  TRANSACTION_TYPE_LABELS,
} from "@/lib/property-types"
import { reportError } from "@/lib/report-error"
import * as accountData from "@/lib/services/account"
import * as propertyService from "@/lib/services/properties"
import type { Actor } from "@/lib/services/types"
import { getAppUrl } from "@/lib/urls"
import type { PropertyInput } from "@/lib/validations/property"

// ChatGPT and Claude decide from these whether to ask before running a tool:
// - destructiveHint: overwrites, removes or takes away access to something, even if it can be undone.
// - openWorldHint: the change can be seen by anyone on the property's public page.
export const ADDS_PUBLIC_CONTENT = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true }
const CHANGES_PUBLIC_CONTENT = { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true }
const DELETES = { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false }

export const NOT_FOUND = "No encontramos esa propiedad en tu cuenta. Usa list_properties para ver los ids."
// Clients registered before properties:write existed keep their old allowed scopes,
// so reconnecting the same client isn't enough: the connector must be re-added.
const MISSING_WRITE_SCOPE =
  "Tu asistente tiene acceso de solo lectura a Conexory. Para permitirle crear y editar propiedades, " +
  "elimina el conector de Conexory en tu asistente y agrégalo de nuevo (no basta con reconectarlo)."
const MISSING_TRANSACTION_TYPE =
  "Esta propiedad no tiene operación (venta, arriendo, arriendo amoblado o permuta). Hay que " +
  "enviarla en transactionType junto con el cambio."

function json(data: unknown): CallToolResult {
  return { content: [{ type: "text", text: JSON.stringify(data) }] }
}

export function failure(message: string, extra: Record<string, unknown> = {}): CallToolResult {
  const text = Object.keys(extra).length > 0 ? JSON.stringify({ error: message, ...extra }) : message
  return { content: [{ type: "text", text }], isError: true }
}

function publicUrl(property: { slug: string; published: boolean }): string | null {
  return property.published ? `${getAppUrl()}/p/${property.slug}` : null
}

export function editUrl(propertyId: string): string {
  return `${getAppUrl()}/dashboard/properties/${propertyId}/edit`
}

function hasWriteScope(ctx: ServerContext): boolean {
  return ctx.http?.authInfo?.scopes?.includes(MCP_WRITE_SCOPE) ?? false
}

// The service's message invites to change plan, which the web can do but OpenAI's
// directory forbids in a connector: here it only explains the limit.
function publishFailure(actor: Actor, result: { error: string; code?: string }): CallToolResult {
  if (result.code !== "plan_limit") return failure(result.error)
  const limit = propertyLimit(hasProAccess(actor))
  return failure(
    `La cuenta ya llegó al límite de ${limit} propiedades activas de su plan. Para publicar esta, primero hay que ` +
      "ocultar o borrar otra.",
  )
}

// Write tools need the write scope and a real account; anything unexpected is
// reported and turned into a generic message instead of leaking internals.
export function writeHandler<Args, Result extends CallToolResult | InputRequiredResult = CallToolResult>(
  name: string,
  run: (actor: Actor, args: Args, ctx: ServerContext) => Promise<Result>,
): (args: Args, ctx: ServerContext) => Promise<Result | CallToolResult> {
  return async (args, ctx) => {
    if (!hasWriteScope(ctx)) return failure(MISSING_WRITE_SCOPE)
    try {
      const actor = await accountData.getActor(userIdFromContext(ctx))
      if (!actor) return failure("No encontramos la cuenta.")
      return await run(actor, args, ctx)
    } catch (error) {
      if (error instanceof ProtocolError) throw error
      await reportError(`MCP tool ${name} failed`, error)
      return failure("No pudimos completar la acción en Conexory. Inténtalo de nuevo en un momento.")
    }
  }
}

const text = (max: number) => z.string().max(max)
const count = z.number().int().min(0).max(1000)
const squareMeters = z.number().positive().max(100_000_000)

const propertyFields = {
  title: text(120).describe("Título corto del anuncio, por ejemplo: Apartamento con balcón en Laureles"),
  type: z
    .enum(PROPERTY_TYPE_IDS)
    .describe(
      "Tipo de propiedad: " + PROPERTY_TYPE_IDS.map((id) => `${id} (${PROPERTY_TYPE_LABELS[id]})`).join(", "),
    ),
  transactionType: z
    .enum(TRANSACTION_TYPE_IDS)
    .describe(
      "Operación: " +
        TRANSACTION_TYPE_IDS.map((id) => `${id} (${TRANSACTION_TYPE_LABELS[id]})`).join(", ") +
        ". No hay un valor por defecto.",
    ),
  priceCOP: z
    .number()
    .int()
    .positive()
    .describe("Precio en pesos colombianos, entero y sin puntos: 450 millones = 450000000"),
  city: text(100).describe("Ciudad, por ejemplo: Medellín"),
  state: text(100).nullable().describe("Departamento, por ejemplo: Antioquia"),
  neighborhood: text(100).nullable().describe("Barrio o sector, por ejemplo: Laureles"),
  areaM2: squareMeters.nullable().describe("Área construida en m²"),
  landAreaM2: squareMeters.nullable().describe("Área del lote en m² (casas, lotes, fincas)"),
  bedrooms: count.nullable().describe("Número de habitaciones"),
  bathrooms: count.nullable().describe("Número de baños"),
  parking: count.nullable().describe("Número de parqueaderos"),
  gatedCommunity: z.boolean().describe("true si está en conjunto cerrado"),
  description: text(1000).nullable().describe("Descripción en español, máximo 1000 caracteres"),
  videoUrl: text(300).nullable().describe("Link de un video de YouTube de la propiedad"),
  showContact: z.boolean().describe("true para mostrar el teléfono del agente en la página pública"),
}

type PropertyFields = { [K in keyof typeof propertyFields]: z.infer<(typeof propertyFields)[K]> }

const optionalText = (v: string | null | undefined) => v ?? ""
const optionalNumber = (v: number | null | undefined) => (v == null ? "" : String(v))

function toPropertyInput(fields: PropertyFields): PropertyInput {
  return {
    title: fields.title,
    type: fields.type,
    transactionType: fields.transactionType,
    price: String(fields.priceCOP),
    city: fields.city,
    state: optionalText(fields.state),
    neighborhood: optionalText(fields.neighborhood),
    area: optionalNumber(fields.areaM2),
    landArea: optionalNumber(fields.landAreaM2),
    bedrooms: optionalNumber(fields.bedrooms),
    bathrooms: optionalNumber(fields.bathrooms),
    parking: optionalNumber(fields.parking),
    gatedCommunity: fields.gatedCommunity,
    description: optionalText(fields.description),
    videoUrl: optionalText(fields.videoUrl),
    showContact: fields.showContact,
    images: [],
  }
}

const PATCH_KEYS: Record<keyof PropertyFields, keyof PropertyInput> = {
  title: "title",
  type: "type",
  transactionType: "transactionType",
  priceCOP: "price",
  city: "city",
  state: "state",
  neighborhood: "neighborhood",
  areaM2: "area",
  landAreaM2: "landArea",
  bedrooms: "bedrooms",
  bathrooms: "bathrooms",
  parking: "parking",
  gatedCommunity: "gatedCommunity",
  description: "description",
  videoUrl: "videoUrl",
  showContact: "showContact",
}

// Only the fields the model sent, in the form's input shape: the service writes
// just these, so the rest of the property stays as it is in the database.
function toPropertyPatch(changes: Partial<PropertyFields>): Partial<PropertyInput> {
  const patch: Record<string, unknown> = {}
  for (const [field, value] of Object.entries(changes)) {
    if (value === undefined) continue
    const key = PATCH_KEYS[field as keyof PropertyFields]
    patch[key] = typeof value === "boolean" ? value : value === null ? "" : String(value)
  }
  return patch as Partial<PropertyInput>
}

function withoutUndefined<T extends object>(patch: T): Partial<T> {
  return Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) as Partial<T>
}

export const propertyId = z.string().min(1).describe("id de la propiedad, tomado de list_properties")

export const setAsCover = z
  .boolean()
  .optional()
  .describe("true: ponerla de portada (primera foto); por defecto va al final de la galería")

export const addedPhotoSchema = z.object({
  uploaded: z.literal(true),
  propertyId: z.string(),
  imageUrl: z.string(),
  isCover: z.boolean(),
  photos: z.number().describe("Total de fotos de la propiedad"),
  remainingPhotos: z.number().describe("Cuántas fotos más permite el plan en esta propiedad"),
  publicUrl: z.string().nullable().describe("null si la propiedad está oculta"),
  editUrl: z.string(),
})

export async function addPhoto(
  actor: Actor,
  property: propertyService.OwnedProperty,
  loadPhoto: () => Promise<Uint8Array>,
  setAsCover: boolean,
): Promise<CallToolResult> {
  const result = await propertyService.addPropertyPhoto(actor, property.id, loadPhoto, { setAsCover })
  if (!result.success) return failure(result.error, { editUrl: editUrl(property.id) })
  const output: z.infer<typeof addedPhotoSchema> = {
    uploaded: true,
    propertyId: property.id,
    imageUrl: result.url,
    isCover: setAsCover || result.photos === 1,
    photos: result.photos,
    remainingPhotos: result.remaining,
    publicUrl: publicUrl(property),
    editUrl: editUrl(property.id),
  }
  return { ...json(output), structuredContent: output }
}

export function registerWriteTools(server: McpServer) {
  server.registerTool(
    "create_property",
    {
      title: "Crear una propiedad",
      description:
        "Crea y publica una propiedad del agente en Conexory y devuelve su link público para compartir. " +
        "Necesita título, tipo, operación, precio y ciudad, con los datos que dio el agente. Queda visible para " +
        "cualquiera que tenga el link y se crea sin fotos: se agregan con upload_property_image o en editUrl. Si la " +
        "cuenta ya llegó al límite de propiedades activas de su plan, no la crea y devuelve un error.",
      inputSchema: z.object({
        ...propertyFields,
        state: propertyFields.state.optional(),
        neighborhood: propertyFields.neighborhood.optional(),
        areaM2: propertyFields.areaM2.optional(),
        landAreaM2: propertyFields.landAreaM2.optional(),
        bedrooms: propertyFields.bedrooms.optional(),
        bathrooms: propertyFields.bathrooms.optional(),
        parking: propertyFields.parking.optional(),
        gatedCommunity: propertyFields.gatedCommunity.optional(),
        description: propertyFields.description.optional(),
        videoUrl: propertyFields.videoUrl.optional(),
        showContact: propertyFields.showContact.optional(),
      }),
      annotations: ADDS_PUBLIC_CONTENT,
    },
    writeHandler("create_property", async (actor, args) => {
      const fields: PropertyFields = {
        gatedCommunity: false,
        showContact: false,
        ...withoutUndefined(args),
      } as PropertyFields
      const result = await propertyService.createProperty(actor, toPropertyInput(fields))
      if (!result.success) return publishFailure(actor, result)
      return json({
        id: result.id,
        published: true,
        publicUrl: publicUrl({ slug: result.slug, published: true }),
        editUrl: editUrl(result.id),
        photos: 0,
      })
    }),
  )

  server.registerTool(
    "update_property",
    {
      title: "Editar una propiedad",
      description:
        "Cambia uno o varios datos de una propiedad del agente (precio, descripción, habitaciones, etc.). " +
        "Reemplaza el valor anterior de los campos enviados y conserva los demás; null borra un dato opcional. Si la " +
        "propiedad está publicada, el cambio se ve de inmediato en su página pública. No cambia las fotos " +
        "(upload_property_image las agrega) ni si está publicada (set_published). Borrar u ordenar fotos, la " +
        "ubicación en el mapa y la versión en inglés solo se hacen desde Conexory (editUrl).",
      inputSchema: z.object({
        propertyId,
        ...Object.fromEntries(
          Object.entries(propertyFields).map(([key, schema]) => [key, schema.optional()]),
        ) as { [K in keyof typeof propertyFields]: z.ZodOptional<(typeof propertyFields)[K]> },
      }),
      annotations: CHANGES_PUBLIC_CONTENT,
    },
    writeHandler("update_property", async (actor, { propertyId, ...changes }) => {
      const current = await propertyService.findOwnedProperty(actor.id, propertyId)
      if (!current) return failure(NOT_FOUND)
      if (!current.transactionType && changes.transactionType === undefined) return failure(MISSING_TRANSACTION_TYPE)
      const result = await propertyService.patchProperty(actor, propertyId, toPropertyPatch(changes))
      if (!result.success) return failure(result.error)
      return json({ id: propertyId, updated: true, publicUrl: publicUrl(current), editUrl: editUrl(propertyId) })
    }),
  )

  server.registerTool(
    "upload_property_image",
    {
      title: "Agregar una foto a una propiedad",
      description:
        "Agrega a la galería de una propiedad una imagen que el agente adjuntó en el chat, sin quitar las que ya " +
        "tiene ni cambiar si está publicada u oculta. Con setAsCover queda de portada y las demás pasan a los " +
        "puestos siguientes. Recibe una foto por llamada y solo archivos adjuntos en el chat, no links de internet; " +
        "sin adjunto, las fotos se suben desde Conexory (editUrl). Si la propiedad está publicada, la foto se ve de " +
        "inmediato en su página pública. Devuelve cuántas fotos tiene y cuántas más permite el plan.",
      inputSchema: z.object({
        propertyId,
        image: attachedImageSchema.describe("Imagen adjuntada por el agente en el chat"),
        setAsCover,
      }),
      outputSchema: addedPhotoSchema,
      annotations: ADDS_PUBLIC_CONTENT,
      _meta: { "openai/fileParams": ["image"] },
    },
    writeHandler("upload_property_image", async (actor, { propertyId, image, setAsCover = false }) => {
      const current = await propertyService.findOwnedProperty(actor.id, propertyId)
      if (!current) return failure(NOT_FOUND)
      return addPhoto(actor, current, () => downloadAttachedImage(image), setAsCover)
    }),
  )

  server.registerTool(
    "set_published",
    {
      title: "Publicar u ocultar una propiedad",
      description:
        "Publica (published: true) u oculta (published: false) una propiedad del agente. Oculta, su link público " +
        "deja de abrir pero la propiedad y sus estadísticas se conservan. Publicada, la puede ver cualquiera que " +
        "tenga el link y cuenta para el límite de propiedades activas del plan; si ya se alcanzó, no la publica y " +
        "devuelve un error.",
      inputSchema: z.object({
        propertyId,
        published: z.boolean().describe("true: publicar; false: ocultar"),
      }),
      annotations: CHANGES_PUBLIC_CONTENT,
    },
    writeHandler("set_published", async (actor, { propertyId, published }) => {
      const current = await propertyService.findOwnedProperty(actor.id, propertyId)
      if (!current) return failure(NOT_FOUND)
      const result = await propertyService.setPublished(actor, propertyId, published)
      if (!result.success) return publishFailure(actor, result)
      return json({ id: propertyId, published, publicUrl: publicUrl({ slug: current.slug, published }) })
    }),
  )

  server.registerTool(
    "delete_property",
    {
      title: "Borrar una propiedad",
      description:
        "Borra para siempre una propiedad del agente, con sus fotos y estadísticas, y su link público deja de abrir. " +
        "No se puede deshacer. Para que solo deje de verse, sin perder los datos, está set_published con " +
        "published: false.",
      inputSchema: z.object({ propertyId }),
      annotations: DELETES,
    },
    writeHandler("delete_property", async (actor, { propertyId }) => {
      const current = await propertyService.findOwnedProperty(actor.id, propertyId)
      if (!current) return failure(NOT_FOUND)
      const result = await propertyService.deleteProperty(actor, propertyId)
      if (!result.success) return failure(result.error)
      return json({ id: propertyId, deleted: true, title: current.title })
    }),
  )

  server.registerTool(
    "get_share_link",
    {
      title: "Link para compartir una propiedad",
      description:
        "Devuelve el link público de una propiedad y sus datos clave (tipo, operación, precio en COP, ubicación, " +
        "habitaciones, baños y área) para escribir el mensaje con el que el agente la comparte por WhatsApp. " +
        "transaction indica si es venta, arriendo, arriendo amoblado o permuta. No envía ningún mensaje. Si la " +
        "propiedad está oculta devuelve un error, porque su link no abre.",
      inputSchema: z.object({ propertyId }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ propertyId }, ctx) => {
      const property = await propertyService.findOwnedProperty(userIdFromContext(ctx), propertyId)
      if (!property) return failure(NOT_FOUND)
      if (!property.published) {
        return failure("La propiedad está oculta, así que su link no abre. Publícala con set_published para compartirla.")
      }
      return json({
        publicUrl: publicUrl(property),
        title: property.title,
        type: PROPERTY_TYPE_LABELS[property.type] ?? property.type,
        transaction: property.transactionType
          ? (TRANSACTION_TYPE_LABELS[property.transactionType] ?? property.transactionType)
          : null,
        priceCOP: Math.round(property.price.toNumber()),
        location: [property.neighborhood, property.city].filter(Boolean).join(", "),
        bedrooms: property.bedrooms,
        bathrooms: property.bathrooms,
        areaM2: property.area,
      })
    },
  )
}
