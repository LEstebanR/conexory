import Link from "next/link"
import Navbar from "@/components/navbar"
import Footer from "@/components/footer"
import TrackPageview from "@/components/track-pageview"
import { Button } from "@/components/ui/button"
import { attributedHref } from "@/lib/attribution"
import {
  FLYER_HEIGHT,
  FLYER_TEMPLATE_LABELS,
  FLYER_WIDTH,
  PUBLIC_FLYER_TEMPLATE_IDS,
  flyerPhotoLimit,
  type PublicFlyerTemplate,
} from "@/lib/flyer-options"
import { serializeJsonLd } from "@/lib/json-ld"
import { pageMetadata } from "@/lib/page-metadata"
import { FLYER_TOOL_PATH, getAppUrl } from "@/lib/urls"
import FlyerGenerator from "./flyer-generator"

const PATH = FLYER_TOOL_PATH
const TITLE = "Generador de flyers inmobiliarios gratis"
const DESCRIPTION =
  "Crea flyers y volantes inmobiliarios gratis en segundos: llena los datos del inmueble, sube tus fotos y descarga una imagen lista para Instagram y WhatsApp. Sin registrarte."

export const metadata = pageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: PATH,
  image: { url: `${PATH}/opengraph-image`, alt: `${TITLE} · Sin registro` },
})

const steps = [
  { title: "Llena los datos", text: "Tipo de inmueble, precio, ciudad y características. Tu teléfono es opcional." },
  { title: "Sube tus fotos", text: "Hasta 4, según el formato. Se usan para armar la imagen y no se guardan." },
  { title: "Descarga y comparte", text: "Una imagen 4:5 en JPG, lista para publicar en Instagram, WhatsApp o Facebook." },
]

function photoCountLabel(template: PublicFlyerTemplate) {
  const limit = flyerPhotoLimit(template)
  return limit === 1 ? "Una sola foto" : `Hasta ${limit} fotos`
}

const formats: Record<PublicFlyerTemplate, { text: string; bestFor: string }> = {
  clasica: {
    text: `${photoCountLabel("clasica")} con el precio y los datos clave en un mismo vistazo.`,
    bestFor: "Casas y apartamentos que se venden por sus espacios: muestra sala, cocina y habitaciones a la vez.",
  },
  ficha: {
    text: `${photoCountLabel("ficha")} y una ficha con área, habitaciones, baños y parqueaderos fácil de leer.`,
    bestFor: "Inmuebles donde las cifras deciden: oficinas, locales, bodegas y lotes.",
  },
  poster: {
    text: `${photoCountLabel("poster")} a todo el ancho con el precio en grande.`,
    bestFor: "Cuando tienes una foto muy buena: fachada, vista o zona social.",
  },
}

const formatUses = [
  {
    title: "Feed de Instagram",
    text: `El flyer mide ${FLYER_WIDTH} × ${FLYER_HEIGHT} px: formato vertical 4:5 compatible con el feed, así se ve completo sin recortes.`,
  },
  {
    title: "WhatsApp",
    text: "Envíalo como imagen en chats, grupos de inmobiliarias o en tu estado. Se ve nítido en el celular y no pesa casi nada.",
  },
  {
    title: "Facebook y Marketplace",
    text: "Súbelo como foto de portada del anuncio: el precio y la ubicación quedan visibles desde el primer vistazo.",
  },
]

const tips = [
  "Usa fotos horizontales, con luz natural y tomadas de día. La primera foto es la que más se ve: elige la mejor.",
  "Escribe el precio completo y aclara si es venta o arriendo. Un flyer sin precio genera mensajes que no terminan en visita.",
  "Pon el barrio además de la ciudad: es lo primero que filtra quien busca vivienda.",
  "Destaca 3 o 4 datos (habitaciones, baños, área, parqueadero) en lugar de una descripción larga.",
  "Incluye tu teléfono para que te escriban directo por WhatsApp desde el flyer.",
]

const faqs = [
  {
    q: "¿Es gratis?",
    a: "Sí. Puedes crear y descargar todos los flyers que quieras sin pagar ni registrarte. Sin cuenta, el flyer lleva una marca discreta de Conexory en la franja inferior.",
  },
  {
    q: "¿Cómo descargo el flyer sin marca de agua?",
    a: "Crea tu cuenta gratis en Conexory e inicia sesión: los flyers que generes desde aquí o desde la app salen sin la marca.",
  },
  {
    q: "¿Guardan mis fotos o los datos del inmueble?",
    a: "No. Las fotos y los datos solo se usan para componer la imagen y no se guardan. Si quieres guardar la propiedad para no volver a escribirla, publícala en Conexory.",
  },
  {
    q: "¿Qué diferencia hay con los flyers dentro de Conexory?",
    a: `Aquí tienes ${PUBLIC_FLYER_TEMPLATE_IDS.length} formatos. En la app tienes más diseños, tu color de marca guardado, y cada inmueble tiene además su propio link para compartir por WhatsApp.`,
  },
]

function faqJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  }
}

function toolJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: TITLE,
    url: `${getAppUrl()}${PATH}`,
    description: DESCRIPTION,
    applicationCategory: "DesignApplication",
    operatingSystem: "Web",
    inLanguage: "es-CO",
    offers: { "@type": "Offer", price: "0", priceCurrency: "COP" },
  }
}

export default function FlyerGeneratorPage() {
  return (
    <main className="min-h-screen bg-white overflow-x-hidden">
      <Navbar />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(toolJsonLd()) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqJsonLd()) }} />

      <section className="mx-auto max-w-6xl px-4 pb-10 pt-32 sm:px-6 lg:px-8 lg:pt-40">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-body">Herramienta gratuita</p>
        <h1 className="mt-3 max-w-3xl text-4xl font-bold tracking-tight text-ink sm:text-5xl">
          Generador de flyers inmobiliarios gratis
        </h1>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-body">
          Diseña el flyer (o volante) de tu inmueble en menos de un minuto, sin registrarte y sin saber de diseño.
          Descárgalo listo para Instagram y WhatsApp.
        </p>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6 lg:px-8">
        <FlyerGenerator />
      </section>

      <section className="bg-canvas-softer">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-bold text-ink sm:text-3xl">Cómo hacer un flyer inmobiliario</h2>
          <ol className="mt-8 grid gap-6 sm:grid-cols-3">
            {steps.map((step, i) => (
              <li key={step.title} className="rounded-2xl bg-white p-6">
                <span className="text-xs font-bold text-mute">0{i + 1}</span>
                <h3 className="mt-2 text-lg font-bold text-ink">{step.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-body">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
        <h2 className="text-2xl font-bold text-ink sm:text-3xl">
          {PUBLIC_FLYER_TEMPLATE_IDS.length} formatos de flyer inmobiliario para elegir
        </h2>
        <p className="mt-3 max-w-2xl leading-relaxed text-body">
          Todos salen en JPG de {FLYER_WIDTH} × {FLYER_HEIGHT} px (proporción 4:5) con tus fotos, el precio, la ubicación y las
          características del inmueble.
        </p>
        <ul className="mt-8 grid gap-6 sm:grid-cols-3">
          {PUBLIC_FLYER_TEMPLATE_IDS.map((id) => (
            <li key={id} className="rounded-2xl border border-hairline p-6">
              <h3 className="text-lg font-bold text-ink">{FLYER_TEMPLATE_LABELS[id]}</h3>
              <p className="mt-1 text-sm leading-relaxed text-body">{formats[id].text}</p>
              <p className="mt-3 text-sm leading-relaxed text-body">
                <span className="font-semibold text-ink">Ideal para: </span>
                {formats[id].bestFor}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section className="bg-canvas-softer">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-bold text-ink sm:text-3xl">Medidas del flyer para Instagram y WhatsApp</h2>
          <ul className="mt-8 grid gap-6 sm:grid-cols-3">
            {formatUses.map((use) => (
              <li key={use.title} className="rounded-2xl bg-white p-6">
                <h3 className="text-lg font-bold text-ink">{use.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-body">{use.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8">
        <h2 className="text-2xl font-bold text-ink sm:text-3xl">Consejos para un buen flyer inmobiliario</h2>
        <ul className="mt-6 space-y-3">
          {tips.map((tip) => (
            <li key={tip} className="flex gap-3 leading-relaxed text-body">
              <span aria-hidden className="mt-2.5 size-1.5 shrink-0 rounded-full bg-ink" />
              {tip}
            </li>
          ))}
        </ul>
      </section>

      <section className="bg-canvas-softer">
        <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-bold text-ink sm:text-3xl">Preguntas frecuentes</h2>
          <div className="mt-6 divide-y divide-hairline">
            {faqs.map((f) => (
              <details key={f.q} className="group py-4">
                <summary className="cursor-pointer list-none font-semibold text-ink">{f.q}</summary>
                <p className="mt-2 text-sm leading-relaxed text-body">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6 lg:px-8">
        <div className="rounded-2xl bg-ink px-6 py-12 text-center text-white sm:px-12">
          <h2 className="text-2xl font-bold sm:text-3xl">¿Quieres que tu inmueble tenga su propio link?</h2>
          <p className="mx-auto mt-3 max-w-xl text-white/70">
            Publícalo en Conexory: guarda sus datos, genera flyers sin marca de agua y compártelo por WhatsApp con
            una vista previa profesional.
          </p>
          <Button asChild size="lg" className="mt-6 bg-white text-ink hover:bg-white/90">
            <Link href={attributedHref("/register", "flyer_tool", "tool")}>Crear cuenta gratis</Link>
          </Button>
        </div>
      </section>

      <Footer />
      <TrackPageview />
    </main>
  )
}
