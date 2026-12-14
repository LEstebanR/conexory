// Options the agent picks in the flyer modal before generating.
// Shared between the client form and the server renderer.

// Every template renders at 4:5, the tallest ratio Instagram's feed shows uncropped.
export const FLYER_WIDTH = 1080
export const FLYER_HEIGHT = 1350

export const FLYER_TEMPLATE_IDS = [
  "clasica",
  "ficha",
  "fotos",
  "editorial",
  "poster",
  "split",
  "gallery",
  "minimal",
  "brutalist",
  "panorama",
] as const
export type FlyerTemplate = (typeof FLYER_TEMPLATE_IDS)[number]

export const FLYER_TEMPLATE_LABELS: Record<FlyerTemplate, string> = {
  clasica: "Clásica",
  ficha: "Ficha técnica",
  fotos: "Fotos",
  editorial: "Editorial",
  poster: "Póster",
  split: "En dos",
  gallery: "Galería",
  minimal: "Minimal",
  brutalist: "Brutalista",
  panorama: "Panorama",
}

export const FLYER_TEMPLATE_DESCRIPTIONS: Record<FlyerTemplate, string> = {
  clasica: "Equilibrio entre foto, precio y datos",
  ficha: "Información técnica con lectura rápida",
  fotos: "La propiedad como protagonista",
  editorial: "Composición de revista inmobiliaria",
  poster: "Impacto visual para compartir",
  split: "Contraste de imagen y contenido",
  gallery: "Más fotos, menos ruido",
  minimal: "Aire, tipografía y elegancia",
  brutalist: "Geometría fuerte y alto contraste",
  panorama: "Una portada cinematográfica",
}

export const FLYER_TEMPLATE_PHOTO_LIMITS: Record<FlyerTemplate, number> = {
  clasica: 4,
  ficha: 3,
  fotos: 4,
  editorial: 1,
  poster: 1,
  split: 2,
  gallery: 4,
  minimal: 1,
  brutalist: 1,
  panorama: 1,
}

// The public generator offers a short selection; the app has every template.
export const PUBLIC_FLYER_TEMPLATE_IDS = ["clasica", "ficha", "poster"] as const satisfies readonly FlyerTemplate[]
export type PublicFlyerTemplate = (typeof PUBLIC_FLYER_TEMPLATE_IDS)[number]
// "1" when the returned flyer carries the Conexory credit (anonymous visitor).
export const PUBLIC_FLYER_WATERMARK_HEADER = "X-Flyer-Watermark"
export const PUBLIC_FLYER_MAX_PHOTO_BYTES = 1_500_000
// Under Vercel's 4.5 MB request body limit for functions.
export const PUBLIC_FLYER_MAX_BODY_BYTES = 4_400_000
// Room left for the text fields and multipart boundaries.
const PUBLIC_FLYER_FORM_MARGIN_BYTES = 100_000

// Bytes each photo may take so all of them together fit in one request.
export function publicFlyerPhotoBudget(photoCount: number): number {
  if (photoCount <= 0) return PUBLIC_FLYER_MAX_PHOTO_BYTES
  const share = Math.floor((PUBLIC_FLYER_MAX_BODY_BYTES - PUBLIC_FLYER_FORM_MARGIN_BYTES) / photoCount)
  return Math.min(PUBLIC_FLYER_MAX_PHOTO_BYTES, share)
}
// A small compressed file can still decode to a huge bitmap; the browser
// already shrinks photos to 1600 px, so anything bigger is refused.
export const PUBLIC_FLYER_MAX_INPUT_PIXELS = 40_000_000

export function flyerPhotoLimit(template: FlyerTemplate): number {
  return FLYER_TEMPLATE_PHOTO_LIMITS[template]
}

export const FLYER_INFO_IDS = ["precio", "caracteristicas", "descripcion", "contacto"] as const
export type FlyerInfo = (typeof FLYER_INFO_IDS)[number]

export const FLYER_HIGHLIGHT_MAX_LENGTH = 80

export const FLYER_INFO_LABELS: Record<FlyerInfo, string> = {
  precio: "Precio",
  caracteristicas: "Características",
  descripcion: "Descripción",
  contacto: "Mis datos de contacto",
}

export type FlyerOptions = {
  template: FlyerTemplate
  highlight?: string
  include: FlyerInfo[]
  accentColor?: string
  photos?: string[]
}

export const DEFAULT_FLYER_OPTIONS: FlyerOptions = {
  template: "clasica",
  include: [...FLYER_INFO_IDS],
}

// Same value as INK in lib/flyer/shared.tsx — duplicated on purpose: that
// module pulls in fs/sharp (server-only) and can't be imported from client
// components like the flyer modal or settings form.
export const DEFAULT_ACCENT_COLOR = "#0a0a0a"
export const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/
