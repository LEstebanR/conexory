import type { ReactNode } from "react"
import Image from "next/image"
import { Sparkles } from "lucide-react"
import AgentProfileMock from "@/components/agent-profile-mock"
import { EXAMPLE_LISTING, EXAMPLE_PHOTOS } from "@/components/example-listing"
import PhotosToChat from "@/components/photos-to-chat"
import Reveal from "@/components/reveal"
import TrackedLink from "@/components/tracked-link"
import { Button } from "@/components/ui/button"
import { CONNECT_AI_PATH } from "@/lib/urls"
import { cn } from "@/lib/utils"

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

function ShareMock() {
  return (
    <div className="rounded-2xl border border-hairline bg-white shadow-xl shadow-black/5 p-6 space-y-4">
      <div className="flex flex-col gap-2.5 rounded-2xl border border-hairline-strong px-4 py-3 sm:flex-row sm:items-center sm:gap-2 sm:rounded-full">
        <div className="flex items-center min-w-0 sm:flex-1">
          <span className="text-sm text-ink truncate">{EXAMPLE_LISTING.link}</span>
        </div>
        <span className="flex items-center justify-center gap-1 bg-canvas-soft rounded-full px-3 py-1.5 text-xs font-semibold text-ink flex-shrink-0">
          Copiar
        </span>
      </div>
      <div className="h-11 rounded-full bg-ink flex items-center justify-center text-sm font-semibold text-white">
        Compartir link
      </div>
      {/* OG image preview — split layout matching real design */}
      <div className="rounded-xl overflow-hidden border border-hairline flex h-24">
        <div className="relative w-[45%] flex-shrink-0">
          <Image src={EXAMPLE_PHOTOS.balcony.src} alt="Preview de la propiedad" fill sizes="160px" className="object-cover" />
        </div>
        <div className="flex-1 bg-black px-3 py-2.5 flex flex-col justify-between">
          <span className="text-[9px] font-bold text-white">Conexory</span>
          <div>
            <p className="text-sm font-bold text-white leading-none">{EXAMPLE_LISTING.price}</p>
            <p className="text-[10px] text-white/60 mt-0.5">{EXAMPLE_LISTING.name}</p>
          </div>
          <div className="flex gap-1 flex-wrap">
            {["3 hab.", "2 baños", "95 m²"].map((f) => (
              <span key={f} className="text-[8px] text-white/70 border border-white/20 rounded-full px-1.5 py-0.5">
                {f}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

const MESSAGE_TYPES = ["Presentación", "Seguimiento", "Precio reducido", "Agendar visita", "Oportunidad", "Inversión"]
const SELECTED_TYPE = "Precio reducido"

function AIMessageMock() {
  return (
    <div className="rounded-2xl border border-hairline bg-white shadow-xl shadow-black/5 p-6 space-y-5">
      <div className="space-y-2.5">
        <p className="text-xs font-medium text-body">Tipo de mensaje</p>
        <div className="flex flex-wrap gap-2">
          {MESSAGE_TYPES.map((type) => (
            <span
              key={type}
              className={cn(
                "rounded-full px-3 py-1.5 text-xs font-semibold",
                type === SELECTED_TYPE ? "bg-ink text-white" : "bg-canvas-soft text-body"
              )}
            >
              {type}
            </span>
          ))}
        </div>
      </div>

      <div className="space-y-3 rounded-2xl bg-canvas-soft p-4 text-sm leading-relaxed text-ink">
        <p>¡Hola! Te tengo buenas noticias del apartamento en El Poblado que te compartí.</p>
        <p>
          Bajó de {EXAMPLE_LISTING.previousPrice} a <strong>{EXAMPLE_LISTING.price}</strong>. Tiene 95 m², 3 habitaciones, 2
          baños, parqueadero y un balcón con vista a las montañas, en unidad cerrada.
        </p>
        <p>¿Te gustaría visitarlo esta semana?</p>
        <p className="font-medium break-words underline underline-offset-2">{EXAMPLE_LISTING.link}</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-sm font-semibold text-white">
          <Sparkles className="h-4 w-4" />
          Generar con IA
        </span>
        <span className="flex h-11 items-center rounded-full border border-hairline-strong px-5 text-sm font-semibold text-ink">
          Enviar por WhatsApp
        </span>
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

const blocks: { title: string; description: string; points: string[]; mock: ReactNode; cta?: ReactNode }[] = [
  {
    title: "Un formulario, nada más.",
    description:
      "Solo fotos, precio y una breve descripción. Sin campos innecesarios ni formularios eternos. Sube las fotos directo desde la cámara de tu celular y publica al instante.",
    points: ["Video, área de lote y conjunto cerrado si aplican", "Funciona 100% desde el celular", "Edita y actualiza cuando quieras"],
    mock: <FormMock />,
  },
  {
    title: "Maneja tus propiedades desde ChatGPT o Claude.",
    description:
      "Conecta tu cuenta y pídelo con tus palabras: publica una propiedad, cambia un precio o pregunta cuál tuvo más visitas. La IA lo hace en Conexory por ti.",
    points: ["Agrega fotos desde el chat en ChatGPT", "Sin costo adicional en Conexory", "Quita el acceso cuando quieras"],
    mock: <ChatMock />,
    cta: (
      <Button size="lg" variant="secondary" className="mt-8" asChild>
        <TrackedLink href={CONNECT_AI_PATH} cta="connect_ai" location="features">
          Conecta tu IA
        </TrackedLink>
      </Button>
    ),
  },
  {
    title: "Mensajes de WhatsApp con IA.",
    description:
      "Elige el tipo de mensaje —presentación, seguimiento, rebaja de precio, invitación a visita— y la IA lo redacta con los datos reales de la propiedad. Tú editas antes de enviar.",
    points: ["6 tipos de mensaje listos", "Detecta cuándo bajó el precio", "El link se agrega solo al final"],
    mock: <AIMessageMock />,
  },
  {
    title: "Un link, una preview perfecta.",
    description:
      "Cada propiedad tiene su URL única. Compártela por cualquier canal y se ve siempre profesional, con foto, precio y detalles en la preview.",
    points: ["Con o sin tus datos de contacto", "Link único por propiedad", "Cambios reflejados al instante"],
    mock: <ShareMock />,
  },
  {
    title: "Analytics por propiedad.",
    description:
      "Cuántas personas vieron cada ficha, cuántas escribieron por WhatsApp y cuántas llegaron por redes o contacto directo. Sabes qué propiedad está funcionando sin adivinar.",
    points: ["Visitas en tiempo real", "Clics en WhatsApp, redes y contacto", "Comparación semana a semana"],
    mock: <AnalyticsMock />,
  },
  {
    title: "Tu portafolio en una página.",
    description:
      "Todas tus propiedades activas en un solo lugar, con tu nombre y tu foto. Una galería que comparte tu marca personal y genera confianza con cada cliente.",
    points: ["Tu marca personal", "Todas tus propiedades activas", "Una sola URL para compartir"],
    mock: <AgentProfileMock />,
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
                    <p className="text-body leading-relaxed mb-6 max-w-md">
                      {block.description}
                    </p>
                    <ul className="space-y-2 border-l-2 border-ink pl-4">
                      {block.points.map((point) => (
                        <li key={point} className="text-sm font-medium text-ink">
                          {point}
                        </li>
                      ))}
                    </ul>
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
