import type { CSSProperties, ReactNode } from "react"
import Image from "next/image"
import { Check, Contact, Eye, MessageCircle, TrendingUp, Users, type LucideIcon } from "lucide-react"
import AgentProfileMock from "@/components/agent-profile-mock"
import { EXAMPLE_LISTING, EXAMPLE_PHOTOS } from "@/components/example-listing"
import ListingMock from "@/components/listing-mock"
import Reveal from "@/components/reveal"
import Scene from "@/components/scene"
import TrackedLink from "@/components/tracked-link"
import TypingDots from "@/components/typing-dots"
import { Button } from "@/components/ui/button"
import { CONNECT_AI_PATH, EXAMPLE_PROPERTY_PATH } from "@/lib/urls"
import { cn } from "@/lib/utils"

const mockCard = "rounded-2xl border border-hairline bg-white shadow-xl shadow-black/5 p-5"

function FormMock() {
  return (
    <Scene className={cn(mockCard, "space-y-4")}>
      <div className="grid grid-cols-3 gap-2">
        <div className="relative aspect-square animate-pop rounded-xl overflow-hidden [animation-delay:200ms]">
          <Image src={EXAMPLE_PHOTOS.livingRoom.src} alt="Foto de la sala" fill sizes="160px" className="object-cover" />
        </div>
        <div className="relative aspect-square animate-pop rounded-xl overflow-hidden [animation-delay:500ms]">
          <Image src={EXAMPLE_PHOTOS.kitchen.src} alt="Foto de la cocina" fill sizes="160px" className="object-cover" />
        </div>
        <div className="aspect-square rounded-xl border-2 border-dashed border-hairline-strong flex items-center justify-center text-2xl font-light text-body">
          +
        </div>
      </div>
      <div className="space-y-1.5">
        <div className="h-2.5 w-16 rounded-full bg-canvas-soft" />
        <div className="h-11 rounded-lg border border-hairline-strong flex items-center px-3 text-sm font-bold text-ink">
          <span className="animate-type [animation-delay:1100ms]">{EXAMPLE_LISTING.price}</span>
        </div>
      </div>
      <div className="space-y-1.5">
        <div className="h-2.5 w-20 rounded-full bg-canvas-soft" />
        <div className="h-16 rounded-lg border border-hairline-strong p-3 space-y-1.5">
          <div className="h-2 w-full animate-type rounded-full bg-surface-pressed [animation-delay:2100ms]" />
          <div className="h-2 w-4/5 animate-type rounded-full bg-surface-pressed [animation-delay:2700ms]" />
        </div>
      </div>
      <div className="relative h-11 animate-press rounded-full bg-ink text-sm font-semibold text-white [animation-delay:3800ms]">
        <span aria-hidden className="absolute inset-0 flex animate-fade-out items-center justify-center [animation-delay:3900ms]">
          Publicar propiedad
        </span>
        <span className="absolute inset-0 flex animate-fade-in items-center justify-center gap-2 [animation-delay:4100ms]">
          <Check className="h-4 w-4" strokeWidth={2.5} />
          Propiedad publicada
        </span>
      </div>
    </Scene>
  )
}

const STATS: { icon: LucideIcon; label: string; value: number; delta?: number }[] = [
  { icon: Eye, label: "Visitas totales", value: 41 },
  { icon: Eye, label: "Esta semana", value: 29, delta: 17 },
  { icon: MessageCircle, label: "Clics WhatsApp", value: 14 },
  { icon: Users, label: "Redes", value: 13 },
  { icon: Contact, label: "Contacto", value: 10 },
]

function AnalyticsMock() {
  return (
    <Scene className={mockCard}>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3">
        {STATS.map(({ icon: Icon, label, value, delta }, i) => (
          <div key={label} className="space-y-1">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-body">
              <Icon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
              {label}
            </dt>
            <dd className="flex items-end gap-1.5">
              <span className="sr-only">{value}</span>
              <span
                aria-hidden
                className="count-up animate-count text-4xl font-bold text-ink tabular-nums"
                style={{ "--count": value, animationDelay: `${200 + i * 150}ms` } as CSSProperties}
              />
              {delta && (
                <span className="mb-1 flex animate-pop items-center gap-0.5 text-xs font-bold text-ink [animation-delay:1700ms]">
                  <TrendingUp className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />+{delta}
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </Scene>
  )
}

function ChatMock() {
  return (
    <Scene className={cn(mockCard, "space-y-5")}>
      <div className="ml-auto w-fit max-w-[85%] space-y-2">
        <div className="relative ml-auto h-24 w-32 animate-pop rounded-2xl overflow-hidden [animation-delay:200ms]">
          <Image src={EXAMPLE_PHOTOS.kitchen.src} alt="Foto adjunta en el chat" fill sizes="128px" className="object-cover" />
        </div>
        <p className="animate-fade-up rounded-2xl bg-canvas-soft px-4 py-3 text-sm text-ink [animation-delay:600ms]">
          Agrega esta foto a mi apartamento de El Poblado y baja el precio a {EXAMPLE_LISTING.price}
        </p>
      </div>
      <div className="relative space-y-3">
        <TypingDots className="absolute top-0 left-0 [animation-delay:1500ms]" />
        <p className="animate-fade-up text-sm text-ink leading-relaxed [animation-delay:2600ms]">
          Listo. El apartamento de El Poblado ya tiene 4 fotos y el nuevo precio es {EXAMPLE_LISTING.price}.
        </p>
        <div className="flex animate-fade-up items-center gap-3 rounded-xl border border-hairline p-3 [animation-delay:3100ms]">
          <div className="relative h-14 w-14 flex-shrink-0 rounded-lg overflow-hidden">
            <Image src={EXAMPLE_PHOTOS.balcony.src} alt={EXAMPLE_LISTING.name} fill sizes="56px" className="object-cover" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-ink">{EXAMPLE_LISTING.price}</p>
            <p className="text-xs text-body truncate">{EXAMPLE_LISTING.link}</p>
          </div>
        </div>
      </div>
    </Scene>
  )
}

type BentoCardProps = {
  title: string
  description: string
  children: ReactNode
  cta?: ReactNode
  dark?: boolean
  wide?: boolean
  className?: string
}

function BentoCard({ title, description, children, cta, dark = false, wide = false, className }: BentoCardProps) {
  return (
    <Reveal className={cn(wide && "lg:col-span-2", className)}>
      <div
        className={cn(
          "flex h-full flex-col gap-8 overflow-clip rounded-3xl p-6 sm:p-8",
          wide && "lg:grid lg:grid-cols-[0.8fr_1fr] lg:items-center lg:gap-10",
          dark ? "bg-ink" : "bg-canvas-softer"
        )}
      >
        <div className={cn(wide && "lg:pl-2")}>
          <h3 className={cn("text-2xl font-bold leading-tight text-balance sm:text-3xl", dark ? "text-white" : "text-ink")}>
            {title}
          </h3>
          <p className={cn("mt-3 max-w-md leading-relaxed", dark ? "text-white/80" : "text-body")}>{description}</p>
          {cta}
        </div>
        {children}
      </div>
    </Reveal>
  )
}

export default function Features() {
  return (
    <section id="features" className="bg-white py-20 lg:py-24">
      <div className="mx-auto max-w-6xl px-5 sm:px-6 lg:px-8">
        <Reveal className="mb-12">
          <h2 className="text-4xl font-bold leading-none text-ink sm:text-5xl">
            Quedas bien con tu cliente.
            <span className="mt-1 block text-body">Y ahorras tiempo.</span>
          </h2>
        </Reveal>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <BentoCard
            wide
            dark
            title="Así la ve tu cliente."
            description="Solo tu propiedad y tu contacto, sin las de otros asesores al lado. La abre sin registrarse."
            cta={
              <Button size="lg" variant="secondary" className="mt-8 border-0" asChild>
                <TrackedLink href={EXAMPLE_PROPERTY_PATH} cta="example_property" location="features">
                  Abrir el ejemplo
                </TrackedLink>
              </Button>
            }
          >
            <div className="-mb-6 h-[30rem] overflow-clip sm:-mb-8 lg:h-[34rem] lg:self-end lg:pt-4">
              <div className="mx-auto max-w-sm">
                <ListingMock />
              </div>
            </div>
          </BentoCard>

          <BentoCard title="Fotos, precio y listo." description="La publicas desde el celular, entre visita y visita. Si cambia el precio, lo editas y el link sigue siendo el mismo.">
            <div className="mt-auto">
              <FormMock />
            </div>
          </BentoCard>

          <BentoCard
            className="lg:row-span-2"
            title="Tu portafolio en una página."
            description="Pon el link en tu Instagram y muestra todas tus propiedades activas."
          >
            <div className="relative -mb-6 h-[30rem] sm:-mb-8 lg:h-auto lg:flex-1">
              <div className="absolute inset-0">
                <AgentProfileMock />
              </div>
            </div>
          </BentoCard>

          <BentoCard
            wide
            title="Descubre qué propiedad interesa más."
            description="Mira las visitas de cada propiedad y, con Pro, los clics en WhatsApp, redes y contacto."
          >
            <AnalyticsMock />
          </BentoCard>

          <BentoCard
            wide
            title="¿Usas ChatGPT? Pídeselo por ahí."
            description="Dile que publique una propiedad, cambie un precio o te cuente cuál tuvo más visitas. También funciona con Claude."
            cta={
              <Button size="lg" variant="secondary" className="mt-6" asChild>
                <TrackedLink href={CONNECT_AI_PATH} cta="connect_ai" location="features">
                  Ver cómo conectarlo
                </TrackedLink>
              </Button>
            }
          >
            <ChatMock />
          </BentoCard>
        </div>
      </div>
    </section>
  )
}
