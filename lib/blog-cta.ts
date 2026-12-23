import { CONNECT_AI_PATH, FLYER_TOOL_PATH } from "@/lib/urls"

export const PRICING_PATH = "/precios"

export type BlogCtaTarget = "flyer_tool" | "pricing" | "connect_ai"

type BlogCta = {
  path: string
  title: string
  text: string
  label: string
}

export const BLOG_CTAS: Record<BlogCtaTarget, BlogCta> = {
  flyer_tool: {
    path: FLYER_TOOL_PATH,
    title: "Convierte tu próxima propiedad en un flyer",
    text: "Llena los datos, sube tus fotos y descarga una imagen lista para WhatsApp e Instagram. Gratis y sin registrarte.",
    label: "Crear flyer gratis",
  },
  pricing: {
    path: PRICING_PATH,
    title: "¿Cuántas propiedades vas a publicar?",
    text: "Empieza gratis y pasa a Pro cuando tu portafolio crezca. Compara lo que incluye cada plan.",
    label: "Ver planes y precios",
  },
  connect_ai: {
    path: CONNECT_AI_PATH,
    title: "Conecta tu portafolio con Claude o ChatGPT",
    text: "Sigue los pasos con capturas y empieza a manejar tus propiedades desde el chat.",
    label: "Ver la guía",
  },
}

export const BLOG_POST_CTA: Record<string, BlogCtaTarget> = {
  "5-errores-fichas-propiedades": "flyer_tool",
  "agente-inmobiliario-digital-colombia": "pricing",
  "arrendar-o-vender-propiedad-colombia": "flyer_tool",
  "claude-chatgpt-asesores-inmobiliarios": "connect_ai",
  "como-compartir-propiedades-whatsapp": "flyer_tool",
  "como-conseguir-clientes-asesor-inmobiliario-colombia": "flyer_tool",
  "como-fijar-precio-propiedad-colombia": "flyer_tool",
  "cuantas-propiedades-portafolio-agente": "pricing",
  "ficha-de-propiedad-perfecta-guia": "flyer_tool",
  "guia-fotografias-propiedades": "flyer_tool",
  "herramientas-digitales-asesores-inmobiliarios-colombia-2026": "pricing",
  "instagram-asesores-inmobiliarios-colombia": "flyer_tool",
  "portales-gratuitos-y-tu-propio-link": "flyer_tool",
  "seguimiento-clientes-potenciales-sin-ser-invasivo": "pricing",
}

export function blogCtaFor(slug: string): BlogCta & { target: BlogCtaTarget } {
  const target = BLOG_POST_CTA[slug] ?? "flyer_tool"
  return { target, ...BLOG_CTAS[target] }
}

export type BlogLinkLocation = "cta" | "inline"

export type BlogToolClick = { target: BlogCtaTarget; slug: string; location: BlogLinkLocation }

export function blogToolHref(path: string, slug: string, medium: BlogLinkLocation): string {
  const params = new URLSearchParams({ utm_source: "blog", utm_medium: medium, utm_campaign: slug })
  return `${path}?${params}`
}

const TOOL_PATHS = Object.values(BLOG_CTAS).map((cta) => cta.path)

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

const INLINE_TOOL_LINK = new RegExp(`\\]\\((${TOOL_PATHS.map(escapeRegExp).join("|")})\\)`, "g")

// Posts link the tools with their bare path so the Markdown stays readable;
// the UTM params are added here, at render time, from the post's slug.
export function addBlogUtmToToolLinks(markdown: string, slug: string): string {
  return markdown.replace(INLINE_TOOL_LINK, (_, path: string) => `](${blogToolHref(path, slug, "inline")})`)
}

function parseRelativeUrl(href: string): URL | null {
  try {
    return new URL(href, "http://blog.invalid")
  } catch {
    return null
  }
}

export function blogToolClickFromHref(href: string): BlogToolClick | null {
  const url = parseRelativeUrl(href)
  if (!url || url.origin !== "http://blog.invalid" || url.searchParams.get("utm_source") !== "blog") return null
  const target = (Object.keys(BLOG_CTAS) as BlogCtaTarget[]).find((t) => BLOG_CTAS[t].path === url.pathname)
  const location = url.searchParams.get("utm_medium")
  const slug = url.searchParams.get("utm_campaign")
  if (!target || !slug || (location !== "cta" && location !== "inline")) return null
  return { target, slug, location }
}
