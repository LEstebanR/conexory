import type { ReactNode } from "react"
import Image from "next/image"
import AgentProfileMock from "@/components/agent-profile-mock"
import { EXAMPLE_LISTING, EXAMPLE_PHOTOS } from "@/components/example-listing"
import PhotosToChat from "@/components/photos-to-chat"
import Reveal from "@/components/reveal"
import TrackedLink from "@/components/tracked-link"
import { Button } from "@/components/ui/button"
import { CONNECT_AI_PATH } from "@/lib/urls"

function FormMock() {
  return (
    <div className="rounded-2xl border border-hairline bg-white shadow-xl shadow-black/5 p-6 space-y-4">
      <div className="grid grid-cols-3 gap-2">
        <div className="relative aspect-square rounded-xl overflow-hidden">
          <Image src={EXAMPLE_PHOTOS.livingRoom.src} alt="Foto de la sala" fill sizes="160px" className="object-cover" />
        </div>
        <div className="relative aspect-square rounded-xl overflow-hidden">
          <Image src={EXAMPLE_PHOTOS.kitchen.src} alt="Foto de la cocina" fill sizes="160px" className="object-cover" />
        </div>
        <div className="aspect-square rounded-xl border-2 border-dashed border-hairline-strong flex items-center justify-center text-2xl font-light text-body">
          +
        </div>
      </div>
      <div className="space-y-1.5">
        <div className="h-2.5 w-16 rounded-full bg-canvas-soft" />
        <div className="h-11 rounded-lg border border-hairline-strong flex items-center px-3 text-sm font-bold text-ink">
          {EXAMPLE_LISTING.price}
        </div>
      </div>
      <div className="space-y-1.5">
        <div className="h-2.5 w-20 rounded-full bg-canvas-soft" />
        <div className="h-16 rounded-lg border border-hairline-strong p-3 space-y-1.5">
          <div className="h-2 w-full rounded-full bg-canvas-soft" />
          <div className="h-2 w-4/5 rounded-full bg-canvas-soft" />
        </div>
      </div>
      <div className="h-11 rounded-full bg-ink flex items-center justify-center text-sm font-semibold text-white">
        Publicar propiedad
      </div>
    </div>
  )
}

function AnalyticsMock() {
  return (
    <div className="rounded-2xl border border-hairline bg-white shadow-xl shadow-black/5 overflow-hidden">
      <Image
        src="/marketing/analytics-panel.png"
        alt="Panel de estadísticas de una propiedad en Conexory: visitas, clics de WhatsApp, redes y contacto"
        width={1408}
        height={284}
        sizes="(max-width: 1024px) 100vw, 500px"
        className="w-full h-auto"
      />
    </div>
  )
}

function ChatMock() {
  return (
    <div className="rounded-2xl border border-hairline bg-white shadow-xl shadow-black/5 p-6 space-y-5">
      <div className="ml-auto w-fit max-w-[85%] space-y-2">
        <div className="relative ml-auto h-24 w-32 rounded-2xl overflow-hidden">
          <Image src={EXAMPLE_PHOTOS.kitchen.src} alt="Foto adjunta en el chat" fill sizes="128px" className="object-cover" />
        </div>
        <p className="rounded-2xl bg-canvas-soft px-4 py-3 text-sm text-ink">
          Agrega esta foto a mi apartamento de El Poblado y baja el precio a {EXAMPLE_LISTING.price}
        </p>
      </div>
      <div className="space-y-3">
        <p className="text-sm text-ink leading-relaxed">
          Listo. El apartamento de El Poblado ya tiene 4 fotos y el nuevo precio es {EXAMPLE_LISTING.price}.
        </p>
        <div className="flex items-center gap-3 rounded-xl border border-hairline p-3">
          <div className="relative h-14 w-14 flex-shrink-0 rounded-lg overflow-hidden">
            <Image src={EXAMPLE_PHOTOS.balcony.src} alt={EXAMPLE_LISTING.name} fill sizes="56px" className="object-cover" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-ink">{EXAMPLE_LISTING.price}</p>
            <p className="text-xs text-body truncate">{EXAMPLE_LISTING.link}</p>
          </div>
        </div>
      </div>
    </div>
  )
}

const blocks: { title: string; description: string; mock: ReactNode; cta?: ReactNode }[] = [
  {
    title: "Un formulario, nada más.",
    description: "Fotos, precio y una breve descripción. Publicas desde tu celular y editas cuando quieras.",
    mock: <FormMock />,
  },
  {
    title: "Tu portafolio en una página.",
    description: "Todas tus propiedades activas en un solo link, con tu nombre y tu foto.",
    mock: <AgentProfileMock />,
  },
  {
    title: "Sabes qué propiedad interesa.",
    description: "Mira las visitas de cada propiedad y, con Pro, los clics en WhatsApp, redes y contacto.",
    mock: <AnalyticsMock />,
  },
  {
    title: "Pídelo desde ChatGPT o Claude.",
    description: "Publica una propiedad, cambia un precio o pregunta cuál tuvo más visitas, con tus palabras.",
    mock: <ChatMock />,
    cta: (
      <Button size="lg" variant="secondary" className="mt-8" asChild>
        <TrackedLink href={CONNECT_AI_PATH} cta="connect_ai" location="features">
          Conecta tu IA
        </TrackedLink>
      </Button>
    ),
  },
]

export default function Features() {
  return (
    <section id="features" className="py-24 bg-white">
      <div className="max-w-6xl mx-auto px-5 sm:px-6 lg:px-8">
        <Reveal className="mb-20 lg:mb-28">
          <PhotosToChat />
        </Reveal>

        <div className="space-y-24">
          {blocks.map((block, i) => {
            const reversed = i % 2 === 1
            return (
              <Reveal key={block.title}>
                <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">
                  {/* Copy */}
                  <div className={reversed ? "lg:order-2" : ""}>
                    <h3 className="font-display text-3xl sm:text-4xl font-bold text-ink leading-tight mb-4">
                      {block.title}
                    </h3>
                    <p className="text-lg text-body leading-relaxed max-w-md">
                      {block.description}
                    </p>
                    {block.cta}
                  </div>

                  {/* Mock */}
                  <div className={reversed ? "lg:order-1" : ""}>{block.mock}</div>
                </div>
              </Reveal>
            )
          })}
        </div>
      </div>
    </section>
  )
}
