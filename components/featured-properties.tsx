import Image from "next/image"
import Link from "next/link"
import { Building2 } from "lucide-react"
import Reveal from "@/components/reveal"
import { formatCOP } from "@/lib/format"
import { PROPERTY_TYPE_LABELS, TRANSACTION_TYPE_LABELS } from "@/lib/property-types"

export type FeaturedProperty = {
  id: string
  slug: string
  title: string
  price: number
  type: string
  transactionType: string | null
  city: string
  neighborhood: string | null
  images: string[]
}

const VISIBLE_COUNT = 3

function PropertyCard({ property }: { property: FeaturedProperty }) {
  const typeLabel = PROPERTY_TYPE_LABELS[property.type] ?? property.type
  const transactionLabel = property.transactionType
    ? TRANSACTION_TYPE_LABELS[property.transactionType] ?? null
    : null
  const location = [property.neighborhood, property.city].filter(Boolean).join(", ")
  const image = property.images[0]

  return (
    <Link
      href={`/p/${property.slug}`}
      target="_blank"
      rel="noopener noreferrer"
      className="group block rounded-2xl overflow-hidden border border-hairline bg-white shadow-sm hover:shadow-xl hover:shadow-black/10 transition-shadow duration-300"
    >
      <div className="relative aspect-[4/3] bg-canvas-soft overflow-hidden">
        {image ? (
          <Image
            src={image}
            alt={property.title}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 360px"
            className="object-cover group-hover:scale-105 transition-transform duration-500"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-body">
            <Building2 className="w-8 h-8" strokeWidth={1.5} />
          </div>
        )}
        <span className="absolute top-3 left-3 bg-white/90 backdrop-blur-sm text-ink text-[10px] font-bold uppercase tracking-wide px-2.5 py-1 rounded-full">
          {typeLabel}
          {transactionLabel ? ` · ${transactionLabel}` : ""}
        </span>
      </div>
      <div className="bg-ink px-4 py-3.5">
        <p className="text-white text-sm font-bold truncate">{property.title}</p>
        {location && (
          <p className="text-white/80 text-xs mt-0.5 truncate">{location}</p>
        )}
        <p className="text-white text-base font-bold mt-1.5">
          {formatCOP(property.price)}
        </p>
      </div>
    </Link>
  )
}

export default function FeaturedProperties({ properties }: { properties: FeaturedProperty[] }) {
  if (properties.length === 0) return null

  return (
    <section id="featured" className="py-14 lg:py-16 bg-canvas-softer">
      <div className="max-w-6xl mx-auto px-5 sm:px-6 lg:px-8">
        <Reveal className="max-w-2xl mb-8 lg:mb-10">
          <h2 className="font-display text-4xl sm:text-5xl font-bold text-ink leading-none">
            Así se ven las propiedades
            <br />
            <span className="text-body">de nuestros agentes.</span>
          </h2>
        </Reveal>

        <div className="-mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-2 [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-3 lg:gap-5 lg:overflow-visible lg:px-0">
          {properties.slice(0, VISIBLE_COUNT).map((property, i) => (
            <Reveal key={property.id} delay={i * 100} className="w-[78%] flex-shrink-0 snap-center sm:w-[45%] lg:w-auto">
              <PropertyCard property={property} />
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}
