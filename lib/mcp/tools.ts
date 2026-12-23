import type { CallToolResult, McpServer, ServerContext } from "@modelcontextprotocol/server"
import { z } from "zod"
import * as accountData from "@/lib/services/account"

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }

export function userIdFromContext(ctx: ServerContext): string {
  const userId = ctx.http?.authInfo?.extra?.userId
  if (typeof userId !== "string" || !userId) throw new Error("Solicitud sin usuario autenticado")
  return userId
}

function json(data: unknown): CallToolResult {
  return { content: [{ type: "text", text: JSON.stringify(data) }] }
}

function notFound(message: string): CallToolResult {
  return { content: [{ type: "text", text: message }], isError: true }
}

export function registerReadTools(server: McpServer) {
  server.registerTool(
    "get_account",
    {
      title: "Ver mi cuenta",
      description:
        "Devuelve la cuenta del agente inmobiliario en Conexory: nombre, link de su perfil público, plan (free o pro), cuántas propiedades tiene " +
        "(total, activas y ocultas) frente al límite de propiedades activas de su plan, el límite de fotos por " +
        "propiedad, las propiedades fijadas y los mensajes con IA usados hoy. Úsala para preguntas sobre el plan, " +
        "los límites o cuánto le queda disponible.",
      annotations: READ_ONLY,
    },
    async (ctx) => {
      const account = await accountData.getAccountSummary(userIdFromContext(ctx))
      return account ? json(account) : notFound("No encontramos la cuenta.")
    },
  )

  server.registerTool(
    "list_properties",
    {
      title: "Listar mis propiedades",
      description:
        "Lista todas las propiedades del agente con sus estadísticas: visitas totales y de los últimos 7 días, " +
        "veces compartida y clics de WhatsApp, además del precio en pesos colombianos (COP), la ubicación, si está " +
        "publicada y su link público (null si está oculta, porque ese link no abre). Úsala para contar propiedades, compararlas o encontrar la que tiene más visitas. " +
        "Para ver el detalle completo de una propiedad usa get_property con su id.",
      inputSchema: z.object({
        published: z
          .boolean()
          .optional()
          .describe("true: solo las publicadas; false: solo las ocultas; omitir: todas"),
        sort: z
          .enum(["recent", "visits", "shares"])
          .optional()
          .describe("Orden: recent (más recientes primero, por defecto), visits o shares (de mayor a menor)"),
      }),
      annotations: READ_ONLY,
    },
    async ({ published, sort }, ctx) => {
      const properties = await accountData.listAccountProperties(userIdFromContext(ctx), { published, sort })
      return json({ count: properties.length, properties })
    },
  )

  server.registerTool(
    "get_property",
    {
      title: "Ver una propiedad",
      description:
        "Devuelve el detalle de una propiedad del agente: características, descripción, precio en COP, si está " +
        "publicada, su link público y estadísticas completas (visitas, compartidos, clics de WhatsApp, redes " +
        "sociales y contacto). Necesita el id que devuelve list_properties.",
      inputSchema: z.object({
        propertyId: z.string().min(1).describe("id de la propiedad, tomado de list_properties"),
      }),
      annotations: READ_ONLY,
    },
    async ({ propertyId }, ctx) => {
      const property = await accountData.getAccountProperty(userIdFromContext(ctx), propertyId)
      return property ? json(property) : notFound("No encontramos esa propiedad en tu cuenta.")
    },
  )
}
