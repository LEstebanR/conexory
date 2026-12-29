import { notFound } from "next/navigation"
import type { Metadata } from "next"
import Link from "next/link"
import Image from "next/image"
import { isDemoAccount } from "@/lib/demo-account"
import { listingOffer } from "@/lib/listing-seo"
import { getPublicProperty } from "@/lib/public-pages"
import { getAppUrl } from "@/lib/urls"
import { attributedHref } from "@/lib/attribution"
import {
  PROPERTY_TYPE_LABELS as TYPE_LABELS,
  PROPERTY_TYPE_LABELS_EN as TYPE_LABELS_EN,
} from "@/lib/property-types"
import { formatCOP } from "@/lib/format"
import PropertyView, { priceSuffix } from "./property-view"
import TrackVisit from "./track-visit"
import { serializeJsonLd } from "@/lib/json-ld"
import { hasWhatsappContact } from "@/lib/phone"

// ── Metadata ───────────────────────────────────────────────────────────────

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ c?: string; lang?: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const { c, lang } = await searchParams
  // A throw here never reaches error.tsx — Next falls back to the not-found
  // metadata, so a DB blip would title the page "Propiedad no encontrada" and
  // tell the visitor (and Google) that a live listing is gone. Degrade to the
  // layout defaults instead and let the page render surface the real failure.
  const property = await getPublicProperty(slug).catch(() => undefined)
  if (property === undefined) return {}
  if (!property || !property.published) notFound()

  const english = lang === "en" && property.englishAvailable
  const type = (english ? TYPE_LABELS_EN : TYPE_LABELS)[property.type] ?? property.type

  const location = [property.neighborhood, property.city, property.state].filter(Boolean).join(", ")

  const features = [
    property.bedrooms != null
      ? `${property.bedrooms} ${english ? property.bedrooms === 1 ? "bedroom" : "bedrooms" : property.bedrooms === 1 ? "habitación" : "habitaciones"}`
      : null,
    property.bathrooms != null
      ? `${property.bathrooms} ${english ? property.bathrooms === 1 ? "bathroom" : "bathrooms" : property.bathrooms === 1 ? "baño" : "baños"}`
      : null,
    property.area != null ? `${property.area} m²` : null,
    property.parking != null
      ? `${property.parking} ${english ? property.parking === 1 ? "parking space" : "parking spaces" : property.parking === 1 ? "parqueadero" : "parqueaderos"}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ")

  const price = `${formatCOP(property.price)}${priceSuffix(property.transactionType, english)}`
  const reachableOnWhatsapp =
    c !== "0" && property.showContact && hasWhatsappContact(property.user)
  const descParts = [
    `${type}${location ? english ? ` in ${location}` : ` en ${location}` : ""}`,
    price,
    features || null,
    reachableOnWhatsapp
      ? english ? "Contact the agent directly by WhatsApp." : "Contacta al asesor directamente por WhatsApp."
      : null,
  ].filter(Boolean)
  const description = descParts.join(". ")

  const ogTitle = `${type}${location ? english ? ` in ${location}` : ` en ${location}` : ""} — ${price}`
  const listingTitle = english ? property.titleEn ?? property.title : property.title
  const ogQuery = new URLSearchParams({ ...(english && { lang: "en" }), ...(c === "0" && { c: "0" }) }).toString()
  const ogImageUrl = `/p/${slug}/og.jpg${ogQuery ? `?${ogQuery}` : ""}`
  const ogImage = {
    url: ogImageUrl,
    width: 1200,
    height: 630,
    type: "image/jpeg",
    alt: listingTitle,
  }

  const meta: Metadata = {
    title: ogTitle,
    description,
    robots: { index: true, follow: true },
    alternates: { canonical: `/p/${slug}${english ? "?lang=en" : ""}` },
    openGraph: {
      type: "website",
      url: `/p/${slug}${english ? "?lang=en" : ""}`,
      title: ogTitle,
      description,
      locale: english ? "en_US" : "es_CO",
      siteName: "Conexory",
      images: [ogImage],
    },
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description,
      images: [ogImageUrl],
    },
  }

  if (c === "0" || isDemoAccount(property.user)) {
    return { ...meta, robots: { index: false, follow: false } }
  }

  return meta
}

// ── Footer ─────────────────────────────────────────────────────────────────

function PageFooter({ english }: { english: boolean }) {
  return (
    <footer className="border-t border-hairline">
      <Link
        href={attributedHref("/", "property_page")}
        className="flex items-center justify-center gap-2 py-5 px-4 text-xs text-body hover:text-ink transition-colors"
      >
        <Image src="/mark-black.png" alt="" width={14} height={14} className="h-3.5 w-3.5" />
        {english ? "Listing made with Conexory" : "Ficha creada con Conexory"}
      </Link>
    </footer>
  )
}

// ── Page ───────────────────────────────────────────────────────────────────

export default async function PublicPropertyPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ c?: string; lang?: string }>
}) {
  const { slug } = await params
  const { c, lang } = await searchParams
  const hideContact = c === "0"

  const property = await getPublicProperty(slug)

  if (!property || !property.published) notFound()

  const english = lang === "en" && property.englishAvailable
  const title = english ? property.titleEn ?? property.title : property.title
  const description = english ? property.descriptionEn ?? property.description : property.description
  const propertyUrl = `${getAppUrl()}/p/${property.slug}`

  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "RealEstateListing",
    name: title,
    description: description ?? undefined,
    url: `${propertyUrl}${english ? "?lang=en" : ""}`,
    datePosted: property.createdAt,
    ...(property.images.length > 0 && { image: property.images }),
    offers: listingOffer(property.transactionType, property.price),
    address: {
      "@type": "PostalAddress",
      ...(property.city && { addressLocality: property.city }),
      ...(property.state && { addressRegion: property.state }),
      addressCountry: "CO",
    },
    ...(property.bedrooms != null && { numberOfRooms: property.bedrooms }),
    ...(property.area != null && {
      floorSize: {
        "@type": "QuantitativeValue",
        value: property.area,
        unitCode: "MTK",
      },
    }),
  }

  return (
    <PropertyView property={property} english={english} hideContact={hideContact}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <TrackVisit propertyId={property.id} />
      <PageFooter english={english} />
    </PropertyView>
  )
}
