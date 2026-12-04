import { ImageResponse } from "next/og"
import sharp from "sharp"
import type { ReactElement } from "react"
import type { Property } from "@prisma/client"
import { PROPERTY_TYPE_LABELS, TRANSACTION_TYPE_LABELS } from "@/lib/property-types"
import { DEFAULT_FLYER_OPTIONS, type FlyerOptions, type FlyerTemplate } from "@/lib/flyer-options"
import { getAppUrl } from "@/lib/urls"
import {
  W,
  H,
  INK,
  MUTE,
  readableOn,
  ensureTextContrast,
  ensureContrastAgainst,
  relativeLuminance,
  type Agent,
  type FlyerData,
  type FlyerProperty,
  loadFont,
  photoAsDataUrl,
  imageBufferAsDataUrl,
  FLYER_RENDER_VERSION,
} from "./shared"
import { templateClasica } from "./clasica"
import { templateFicha } from "./ficha"
import { templateFotos } from "./fotos"
import { templateSinFotos } from "./sin-fotos"
import {
  templateBrutalist,
  templateEditorial,
  templateGallery,
  templateMinimal,
  templatePanorama,
  templatePoster,
  templateSplit,
} from "./extra"

export { FLYER_RENDER_VERSION, imageBufferAsDataUrl }

const templateRenderers: Record<FlyerTemplate, (data: FlyerData) => ReactElement> = {
  clasica: templateClasica,
  ficha: templateFicha,
  fotos: templateFotos,
  editorial: templateEditorial,
  poster: templatePoster,
  split: templateSplit,
  gallery: templateGallery,
  minimal: templateMinimal,
  brutalist: templateBrutalist,
  panorama: templatePanorama,
}

// Read once at module load, not per request — matches the markWhite/markBlack
// pattern in shared.tsx instead of blocking the event loop on every render.
const fontBold = loadFont("inter-bold.woff")
const fontBlack = loadFont("inter-black.woff")

export async function generateFlyerJpeg(
  property: Property,
  agent: Agent,
  options: FlyerOptions = DEFAULT_FLYER_OPTIONS
): Promise<Buffer> {
  const photos = (
    await Promise.all(
      (options.photos?.length ? options.photos : property.images.slice(0, 6)).map((url, i) =>
        photoAsDataUrl(url, i === 0 ? 1400 : 800)
      )
    )
  ).filter((p): p is string => p !== null)

  return renderFlyerJpeg({
    property,
    agent,
    options,
    photos,
    publicPath: `${appHost()}/p/${property.slug}`,
  })
}

export type RenderFlyerInput = {
  property: FlyerProperty
  agent: Agent
  options: FlyerOptions
  // Already-encoded data URLs, in display order.
  photos: string[]
  publicPath: string | null
  watermark?: boolean
}

// Renders without reading the database or storage, so the public generator
// can use it for anonymous visitors.
export async function renderFlyerJpeg({
  property,
  agent,
  options,
  photos,
  publicPath,
  watermark = false,
}: RenderFlyerInput): Promise<Buffer> {
  const typeLabel = PROPERTY_TYPE_LABELS[property.type] ?? property.type
  const transactionLabel = property.transactionType
    ? TRANSACTION_TYPE_LABELS[property.transactionType] ?? null
    : null
  const accentColor = options.accentColor || INK

  const data: FlyerData = {
    property,
    agent,
    options,
    typeLabel,
    transactionLabel,
    publicPath,
    watermark: watermark ? `Hecho con Conexory · ${appHost().replace(/^www\./, "")}` : null,
    photos,
    accentColor,
    accentOnColor: readableOn(accentColor),
    primaryTextColor: ensureTextContrast(accentColor),
    mutedOnAccentColor: ensureContrastAgainst(MUTE, relativeLuminance(accentColor)),
  }

  const node = photos.length === 0 ? templateSinFotos(data) : templateRenderers[options.template](data)

  const fonts = [
    { name: "Inter", data: fontBold, weight: 700 as const, style: "normal" as const },
    { name: "Inter", data: fontBlack, weight: 900 as const, style: "normal" as const },
  ]

  const png = Buffer.from(
    await new ImageResponse(node, { width: W, height: H, fonts }).arrayBuffer()
  )
  return sharp(png).jpeg({ quality: 84, mozjpeg: true }).toBuffer()
}

function appHost(): string {
  return getAppUrl().replace(/^https?:\/\//, "")
}
