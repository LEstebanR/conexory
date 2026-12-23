import { createHash } from "node:crypto"
import { ResourceTemplate, type McpServer } from "@modelcontextprotocol/server"
import { z } from "zod"
import { PROPERTY_CARDS_HTML } from "@/lib/mcp/property-cards-widget"
import { userIdFromContext } from "@/lib/mcp/tools"
import * as accountData from "@/lib/services/account"
import { getAppUrl } from "@/lib/urls"

export const MAX_PROPERTY_CARDS = 8

const WIDGET_MIME_TYPE = "text/html;profile=mcp-app"

// Chat apps cache the page by its URI, so the URI changes with the content. They also
// keep the tool list for a while: an older URI has to keep answering after a deploy.
const WIDGET_VERSION = createHash("sha256").update(PROPERTY_CARDS_HTML).digest("hex").slice(0, 12)
export const PROPERTY_CARDS_URI = `ui://conexory/property-cards/${WIDGET_VERSION}`

export function registerPropertyCards(server: McpServer) {
  server.registerResource(
    "property-cards",
    new ResourceTemplate("ui://conexory/property-cards/{version}", {
      list: () => ({
        resources: [{ uri: PROPERTY_CARDS_URI, name: "property-cards", mimeType: WIDGET_MIME_TYPE }],
      }),
    }),
    { title: "Tarjetas de propiedades", mimeType: WIDGET_MIME_TYPE },
    (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: WIDGET_MIME_TYPE,
          text: PROPERTY_CARDS_HTML,
          _meta: {
            ui: { prefersBorder: false, csp: { resourceDomains: [getAppUrl()], connectDomains: [] } },
            // ChatGPT's alias of ui.domain, which its directory requires. Not the standard key:
            // Claude only accepts its own sandbox host there and shows an error instead of the cards.
            "openai/widgetDomain": getAppUrl(),
          },
        },
      ],
    }),
  )

  server.registerTool(
    "show_properties",
    {
      title: "Mostrar propiedades",
      description:
        "Muestra en el chat tarjetas con la foto, el precio y los links de una o varias propiedades del agente. " +
        "Úsala cuando el agente quiera ver sus propiedades, y después de crear, editar o agregarle fotos a una. " +
        "Necesita los id que devuelve list_properties y las muestra en ese orden. No incluye conteos ni " +
        "estadísticas: esos datos están en list_properties y get_property.",
      inputSchema: z.object({
        propertyIds: z
          .array(z.string().min(1).max(50))
          .min(1)
          .max(MAX_PROPERTY_CARDS)
          .describe(`De 1 a ${MAX_PROPERTY_CARDS} id de propiedades, tomados de list_properties`),
      }),
      outputSchema: z.object({
        properties: z.array(
          z.object({
            id: z.string(),
            title: z.string(),
            price: z.string(),
            details: z.string(),
            published: z.boolean(),
            photoUrl: z.string().nullable(),
            publicUrl: z.string().nullable().describe("null si la propiedad está oculta"),
            editUrl: z.string(),
          }),
        ),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      _meta: {
        ui: { resourceUri: PROPERTY_CARDS_URI },
        "openai/toolInvocation/invoking": "Buscando tus propiedades…",
        "openai/toolInvocation/invoked": "Propiedades listas",
      },
    },
    async ({ propertyIds }, ctx) => {
      const properties = await accountData.getPropertyCards(userIdFromContext(ctx), propertyIds)
      if (properties.length === 0) {
        return { content: [{ type: "text", text: "No encontramos esas propiedades en tu cuenta." }], isError: true }
      }
      const output = { properties }
      return { content: [{ type: "text", text: JSON.stringify(output) }], structuredContent: output }
    },
  )
}
