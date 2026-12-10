import type { CallToolResult, McpServer, ServerContext } from "@modelcontextprotocol/server"
import { z } from "zod"
import { userIdFromContext } from "@/lib/mcp/tools"
import { MCP_WRITE_SCOPE } from "@/lib/oauth"
import { hasProAccess } from "@/lib/plans"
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

const WRITE = { readOnlyHint: false, destructiveHint: false, openWorldHint: false }

const NOT_FOUND = "No encontramos esa propiedad en tu cuenta. Usa list_properties para ver los ids."
const MISSING_WRITE_SCOPE =
  "Tu asistente tiene acceso de solo lectura a Conexory. Desconecta y vuelve a conectar Conexory para " +
  "permitirle crear y editar propiedades."

function json(data: unknown): CallToolResult {
  return { content: [{ type: "text", text: JSON.stringify(data) }] }
}

function failure(message: string, extra: Record<string, unknown> = {}): CallToolResult {
  const text = Object.keys(extra).length > 0 ? JSON.stringify({ error: message, ...extra }) : message
  return { content: [{ type: "text", text }], isError: true }
}

function publicUrl(property: { slug: string; published: boolean }): string | null {
  return property.published ? `${getAppUrl()}/p/${property.slug}` : null
}

function editUrl(propertyId: string): string {
  return `${getAppUrl()}/dashboard/properties/${propertyId}/edit`
}

function hasWriteScope(ctx: ServerContext): boolean {
  return ctx.http?.authInfo?.scopes?.includes(MCP_WRITE_SCOPE) ?? false
}

function serviceFailure(actor: Actor, result: { error: string; code?: string }): CallToolResult {
  if (result.code === "plan_limit" && !hasProAccess(actor)) {
    return failure(result.error, { upgradeUrl: `${getAppUrl()}/dashboard/upgrade` })
  }
  return failure(result.error)
}

// Write tools need the write scope and a real account; anything unexpected is
// reported and turned into a generic message instead of leaking internals.
function writeHandler<Args>(
  name: string,
  run: (actor: Actor, args: Args) => Promise<CallToolResult>,
): (args: Args, ctx: ServerContext) => Promise<CallToolResult> {
  return async (args, ctx) => {
    if (!hasWriteScope(ctx)) return failure(MISSING_WRITE_SCOPE)
    try {
      const actor = await accountData.getActor(userIdFromContext(ctx))
      if (!actor) return failure("No encontramos la cuenta.")
      return await run(actor, args)
    } catch (error) {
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
        ". Pregúntale al agente si no es claro; no asumas venta.",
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

function toPropertyInput(fields: PropertyFields, base: Partial<PropertyInput>): PropertyInput {
  return {
    ...base,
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
    images: base.images ?? [],
  }
}

function currentFields(property: propertyService.OwnedProperty): PropertyFields {
  return {
    title: property.title,
    type: property.type as PropertyFields["type"],
    transactionType: property.transactionType as PropertyFields["transactionType"],
    priceCOP: Math.round(property.price.toNumber()),
    city: property.city,
    state: property.state,
    neighborhood: property.neighborhood,
    areaM2: property.area,
    landAreaM2: property.landArea,
    bedrooms: property.bedrooms,
    bathrooms: property.bathrooms,
    parking: property.parking,
    gatedCommunity: property.gatedCommunity,
    description: property.description,
    videoUrl: property.videoUrl,
    showContact: property.showContact,
  }
}

// Fields the chat can't edit (photos, map pin, English version) are carried over as they are.
function preservedFields(property: propertyService.OwnedProperty): Partial<PropertyInput> {
  return {
    images: property.images,
    latitude: property.latitude,
    longitude: property.longitude,
    englishAvailable: property.englishAvailable,
    titleEn: property.titleEn ?? "",
    descriptionEn: property.descriptionEn ?? "",
  }
}

function withoutUndefined<T extends object>(patch: T): Partial<T> {
  return Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) as Partial<T>
}

const propertyId = z.string().min(1).describe("id de la propiedad, tomado de list_properties")

export function registerWriteTools(server: McpServer) {
  server.registerTool(
    "create_property",
    {
      title: "Crear una propiedad",
      description:
        "Crea y publica una propiedad del agente en Conexory y devuelve su link público para compartir. " +
        "Pide al agente los datos obligatorios que falten (título, tipo, operación, precio y ciudad) en vez de " +
        "inventarlos. No se pueden subir fotos desde el chat: después de crearla, comparte editUrl para que el " +
        "agente agregue las fotos desde Conexory. Si el plan no permite más propiedades activas, devuelve el " +
        "error y, en el plan gratuito, upgradeUrl para pasar a Pro.",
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
      annotations: { ...WRITE, idempotentHint: false },
    },
    writeHandler("create_property", async (actor, args) => {
      const fields: PropertyFields = {
        gatedCommunity: false,
        showContact: false,
        ...withoutUndefined(args),
      } as PropertyFields
      const result = await propertyService.createProperty(actor, toPropertyInput(fields, {}))
      if (!result.success) return serviceFailure(actor, result)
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
        "Cambia uno o varios datos de una propiedad del agente (precio, descripción, habitaciones, etc.). Envía " +
        "solo los campos que cambian; los demás se conservan. Usa null para borrar un dato opcional. Las fotos, " +
        "la ubicación en el mapa y la versión en inglés solo se editan desde Conexory (editUrl). Para publicarla " +
        "u ocultarla usa set_published.",
      inputSchema: z.object({
        propertyId,
        ...Object.fromEntries(
          Object.entries(propertyFields).map(([key, schema]) => [key, schema.optional()]),
        ) as { [K in keyof typeof propertyFields]: z.ZodOptional<(typeof propertyFields)[K]> },
      }),
      annotations: { ...WRITE, idempotentHint: true },
    },
    writeHandler("update_property", async (actor, { propertyId, ...patch }) => {
      const current = await propertyService.findOwnedProperty(actor.id, propertyId)
      if (!current) return failure(NOT_FOUND)
      const fields = { ...currentFields(current), ...withoutUndefined(patch) } as PropertyFields
      const result = await propertyService.updateProperty(
        actor,
        propertyId,
        toPropertyInput(fields, preservedFields(current)),
      )
      if (!result.success) return serviceFailure(actor, result)
      return json({ id: propertyId, updated: true, publicUrl: publicUrl(current), editUrl: editUrl(propertyId) })
    }),
  )

  server.registerTool(
    "set_published",
    {
      title: "Publicar u ocultar una propiedad",
      description:
        "Publica (published: true) u oculta (published: false) una propiedad del agente. Oculta, su link público " +
        "deja de abrir pero la propiedad y sus estadísticas se conservan. Publicar cuenta contra el límite de " +
        "propiedades activas del plan; si se supera devuelve el error y, en el plan gratuito, upgradeUrl.",
      inputSchema: z.object({
        propertyId,
        published: z.boolean().describe("true: publicar; false: ocultar"),
      }),
      annotations: { ...WRITE, idempotentHint: true },
    },
    writeHandler("set_published", async (actor, { propertyId, published }) => {
      const current = await propertyService.findOwnedProperty(actor.id, propertyId)
      if (!current) return failure(NOT_FOUND)
      const result = await propertyService.setPublished(actor, propertyId, published)
      if (!result.success) return serviceFailure(actor, result)
      return json({ id: propertyId, published, publicUrl: publicUrl({ slug: current.slug, published }) })
    }),
  )

  server.registerTool(
    "delete_property",
    {
      title: "Borrar una propiedad",
      description:
        "Borra para siempre una propiedad del agente, con sus fotos y estadísticas. No se puede deshacer: " +
        "confirma con el agente cuál propiedad es (título y ubicación) antes de llamarla. Si solo quiere que " +
        "deje de verse, usa set_published con published: false.",
      inputSchema: z.object({ propertyId }),
      annotations: { ...WRITE, destructiveHint: true, idempotentHint: true },
    },
    writeHandler("delete_property", async (actor, { propertyId }) => {
      const current = await propertyService.findOwnedProperty(actor.id, propertyId)
      if (!current) return failure(NOT_FOUND)
      const result = await propertyService.deleteProperty(actor, propertyId)
      if (!result.success) return serviceFailure(actor, result)
      return json({ id: propertyId, deleted: true, title: current.title })
    }),
  )

  server.registerTool(
    "get_share_link",
    {
      title: "Link para compartir una propiedad",
      description:
        "Devuelve el link público de una propiedad y los datos clave para que redactes tú mismo el mensaje de " +
        "WhatsApp. Usa la operación que viene en transaction (no digas \"en venta\" si es arriendo o permuta). " +
        "Si la propiedad está oculta, el link no abre: ofrécele publicarla con set_published.",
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
