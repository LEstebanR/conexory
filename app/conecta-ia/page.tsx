import Image, { type StaticImageData } from "next/image"
import Link from "next/link"
import CopyButton from "@/components/copy-button"
import Footer from "@/components/footer"
import Navbar from "@/components/navbar"
import TrackPageview from "@/components/track-pageview"
import { Button } from "@/components/ui/button"
import { serializeJsonLd } from "@/lib/json-ld"
import { MCP_RESOURCE_PATH } from "@/lib/oauth"
import { pageMetadata } from "@/lib/page-metadata"
import { CONNECT_AI_PATH, getAppUrl } from "@/lib/urls"
import chatgptChat from "@/public/marketing/connect-ai/chatgpt-chat.png"
import chatgptForm from "@/public/marketing/connect-ai/chatgpt-form.png"
import chatgptMenu from "@/public/marketing/connect-ai/chatgpt-menu.png"
import claudeAdd from "@/public/marketing/connect-ai/claude-add.png"
import claudeMenu from "@/public/marketing/connect-ai/claude-menu.png"
import claudeUrl from "@/public/marketing/connect-ai/claude-url.png"
import consentChatgpt from "@/public/marketing/connect-ai/consent-chatgpt.png"
import consentClaude from "@/public/marketing/connect-ai/consent-claude.png"

export const metadata = pageMetadata({
  title: "Conecta Conexory con Claude y ChatGPT",
  description:
    "Guía paso a paso para conectar tu cuenta de Conexory con Claude o ChatGPT y consultar, crear y compartir tus propiedades desde el chat.",
  path: CONNECT_AI_PATH,
})

const SERVER_URL = `${getAppUrl()}${MCP_RESOURCE_PATH}`

const CONNECT_PROMPT = `Quiero conectar contigo mi cuenta de Conexory, la app donde publico mis propiedades. Conexory tiene un servidor MCP remoto con inicio de sesión OAuth en esta dirección:

${SERVER_URL}

Si puedes agregar servidores MCP por tu cuenta, agrégalo con el nombre "Conexory" y dime cómo autorizar el acceso.

Si no puedes, guíame para agregarlo como conector personalizado en la configuración de esta app. Dame un solo paso a la vez, en español sencillo, y espera a que te confirme antes de seguir. La guía oficial está en ${getAppUrl()}${CONNECT_AI_PATH}

No me pidas mi contraseña: solo la escribo en la página de Conexory. Cuando quede conectado, dime cuántas propiedades activas tengo.`

type Step = { title: string; text: string; image?: { src: StaticImageData; alt: string } }

const consentStep = (assistant: string, src: StaticImageData): Step => ({
  title: "Permite el acceso",
  text: `Se abre Conexory. Inicia sesión si te lo pide, revisa lo que ${assistant} podrá ver y hacer, y pulsa «Permitir acceso».`,
  image: { src, alt: `Pantalla de Conexory con los permisos que pide ${assistant} y el botón Permitir acceso` },
})

const assistants: { id: string; name: string; requirement: string; steps: Step[] }[] = [
  {
    id: "claude",
    name: "Claude",
    requirement:
      "Funciona en todos los planes. El gratuito permite un solo conector personalizado. Haz la conexión desde un computador.",
    steps: [
      {
        title: "Abre los plugins de Claude",
        text: "Entra a claude.ai/plugins, pulsa «Add» y elige «Add custom connector».",
        image: { src: claudeMenu, alt: "Menú Add de Claude con la opción Add custom connector resaltada" },
      },
      {
        title: "Pega la dirección de Conexory",
        text: "Pégala en «Server URL» y pulsa «Continue». Claude muestra un aviso en todos los conectores que no están en su directorio.",
        image: { src: claudeUrl, alt: "Formulario de Claude con la dirección de Conexory en el campo Server URL" },
      },
      {
        title: "Agrega el conector",
        text: "Ponle el nombre «Conexory», deja las demás opciones como aparecen y pulsa «Add».",
        image: { src: claudeAdd, alt: "Formulario de Claude con el nombre del conector y OAuth detectado automáticamente" },
      },
      consentStep("Claude", consentClaude),
      {
        title: "Haz tu primera pregunta",
        text: "En un chat nuevo escribe: «¿Cuántas propiedades activas tengo en Conexory?». Si no responde con tus datos, pulsa «+», entra a «Connectors» y activa Conexory.",
      },
    ],
  },
  {
    id: "chatgpt",
    name: "ChatGPT",
    requirement:
      "OpenAI lo ofrece en Business, Enterprise y Edu, y también lo probamos con Plus. Según tu plan, ChatGPT puede limitar las acciones a solo consultas. Haz la conexión desde la versión web.",
    steps: [
      {
        title: "Abre los plugins de ChatGPT",
        text: "Entra a chatgpt.com/plugins, pulsa «Add» y elige «Add custom MCP server». Si no ves esa opción, tu plan no la incluye.",
        image: { src: chatgptMenu, alt: "Menú Add de ChatGPT con la opción Add custom MCP server" },
      },
      {
        title: "Llena el formulario",
        text: "En «Name» escribe Conexory, en «Server URL» pega la dirección y deja «OAuth» en Authentication. Lee el aviso de riesgo, marca «I understand and want to continue» y pulsa «Create as a plugin».",
        image: { src: chatgptForm, alt: "Formulario de ChatGPT con el nombre Conexory, la dirección del servidor y OAuth" },
      },
      consentStep("ChatGPT", consentChatgpt),
      {
        title: "Haz tu primera pregunta",
        text: "En un chat nuevo escribe: «¿Cuántas propiedades activas tengo en Conexory?».",
        image: { src: chatgptChat, alt: "ChatGPT responde cuántas propiedades activas tiene la cuenta de Conexory" },
      },
    ],
  },
]

const examplePrompts = [
  "Publica en Conexory un apartamento en arriendo en Laureles, Medellín: 3 habitaciones, 2 baños, 85 m², $2.800.000.",
  "¿Cuál de mis propiedades tuvo más visitas en los últimos 7 días?",
  "Baja el precio de la casa de Envigado a $620.000.000.",
  "Dame el link del apartamento de Chapinero y escríbeme un mensaje de WhatsApp para enviárselo a un cliente.",
  "Oculta la bodega de Itagüí, ya se arrendó.",
  "Revisa las descripciones de mis propiedades y dime cuáles debería mejorar.",
]

const canSee = [
  "Tu nombre, tu correo, tu plan y tus límites",
  "Tus propiedades y sus datos, incluidas las ocultas",
  "Las visitas, los compartidos y los clics de contacto de cada propiedad",
]

const canDo = [
  "Crear y editar tus propiedades",
  "Publicarlas u ocultarlas",
  "Borrarlas para siempre, con sus fotos y estadísticas",
]

const cannotDo = [
  "Ver tu contraseña o tus datos de pago",
  "Subir fotos: te da un link para agregarlas en Conexory",
  "Ver o cambiar las cuentas de otros agentes",
]

const faqs = [
  {
    q: "¿Tiene costo?",
    a: "Conexory no cobra por la conexión y funciona con el plan gratuito. Los límites de propiedades de tu plan son los mismos desde el chat. Claude y ChatGPT tienen sus propios planes y precios.",
  },
  {
    q: "¿Cómo quito el acceso?",
    a: "En Conexory entra a Configuración, busca «Apps conectadas» y pulsa «Revocar». El asistente pierde el acceso de inmediato.",
  },
  {
    q: "Mi asistente dice que solo tiene acceso de lectura. ¿Qué hago?",
    a: "Elimina el conector de Conexory en tu asistente y agrégalo de nuevo con los pasos de esta guía. En la pantalla de permisos debe aparecer «Podrá hacer por ti». Si aparece y aun así no puede hacer cambios, es un límite de tu plan en el asistente.",
  },
  {
    q: "¿Puede borrar una propiedad por error?",
    a: "Le pedimos al asistente que confirme contigo antes de borrar, pero puede equivocarse y el borrado no se puede deshacer. Lee lo que va a hacer antes de aprobarlo. Si solo quieres que una propiedad deje de verse, pídele que la oculte.",
  },
  {
    q: "¿Puedo usarlo desde el celular?",
    a: "Haz la conexión desde un computador. Después, en la app de Claude para celular puedes usar los conectores que ya agregaste. En ChatGPT, los servidores personalizados solo funcionan en la versión web.",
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

function PermissionList({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="rounded-2xl bg-white p-6">
      <h3 className="text-lg font-bold text-ink">{title}</h3>
      <ul className="mt-3 space-y-2.5">
        {items.map((item) => (
          <li key={item} className="flex gap-3 text-sm leading-relaxed text-body">
            <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-ink" />
            {item}
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function ConnectAiPage() {
  return (
    <main className="min-h-screen bg-white overflow-x-hidden">
      <Navbar />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqJsonLd()) }} />

      <section className="mx-auto max-w-6xl px-4 pb-16 pt-32 sm:px-6 lg:px-8 lg:pt-40">
        <h1 className="max-w-3xl text-4xl font-bold tracking-tight text-ink sm:text-5xl">
          Conecta Conexory con Claude y ChatGPT
        </h1>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-body">
          Pídele a tu asistente de IA que publique una propiedad, cambie un precio o te diga cuál tiene más visitas.
          Solo necesitas tu cuenta de Conexory y esta dirección:
        </p>
        <div className="mt-6 flex max-w-xl flex-col gap-3 rounded-2xl bg-canvas-soft p-4 sm:flex-row sm:items-center">
          <code className="flex-1 break-all px-1 text-sm font-semibold text-ink">{SERVER_URL}</code>
          <CopyButton text={SERVER_URL} label="Copiar dirección" />
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          {assistants.map(({ id, name }) => (
            <Button key={id} variant="outline" asChild>
              <a href={`#${id}`}>Pasos para {name}</a>
            </Button>
          ))}
        </div>
      </section>

      {assistants.map(({ id, name, requirement, steps }) => (
        <section key={id} id={id} className="scroll-mt-16 border-t border-hairline">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
            <h2 className="text-2xl font-bold text-ink sm:text-3xl">Cómo conectar {name}</h2>
            <p className="mt-3 max-w-2xl leading-relaxed text-body">{requirement}</p>
            <ol className="mt-10 space-y-12">
              {steps.map((step, i) => (
                <li key={step.title} className="grid gap-5 md:grid-cols-2 md:gap-12">
                  <div>
                    <h3 className="text-lg font-bold text-ink">
                      {i + 1}. {step.title}
                    </h3>
                    <p className="mt-2 leading-relaxed text-body">{step.text}</p>
                  </div>
                  {step.image && (
                    <Image
                      src={step.image.src}
                      alt={step.image.alt}
                      sizes="(min-width: 768px) 520px, 100vw"
                      className="h-auto max-h-[32rem] w-auto max-w-full justify-self-start rounded-2xl border border-hairline"
                    />
                  )}
                </li>
              ))}
            </ol>
          </div>
        </section>
      ))}

      <section className="bg-canvas-softer">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-bold text-ink sm:text-3xl">¿Prefieres que tu asistente te guíe?</h2>
          <p className="mt-3 max-w-2xl leading-relaxed text-body">
            Copia este mensaje y pégalo en un chat. Claude y ChatGPT no pueden agregar el conector por ti, pero te
            acompañan paso a paso. Los asistentes que ejecutan comandos, como Claude Code o Codex, sí pueden
            configurarlo; tú solo autorizas el acceso.
          </p>
          <div className="mt-6 max-w-3xl rounded-2xl bg-white p-6">
            <p className="whitespace-pre-line break-words text-sm leading-relaxed text-ink">{CONNECT_PROMPT}</p>
            <CopyButton text={CONNECT_PROMPT} label="Copiar mensaje" className="mt-5" />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
        <h2 className="text-2xl font-bold text-ink sm:text-3xl">Qué puedes pedirle</h2>
        <ul className="mt-8 grid gap-4 md:grid-cols-2">
          {examplePrompts.map((prompt) => (
            <li key={prompt} className="rounded-2xl border border-hairline p-5 leading-relaxed text-ink">
              «{prompt}»
            </li>
          ))}
        </ul>
      </section>

      <section className="bg-canvas-softer">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-bold text-ink sm:text-3xl">Qué puede ver y hacer la IA</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            <PermissionList title="Puede ver" items={canSee} />
            <PermissionList title="Puede hacer si se lo pides" items={canDo} />
            <PermissionList title="No puede" items={cannotDo} />
          </div>
          <p className="mt-6 max-w-3xl text-sm leading-relaxed text-body">
            Lo que el asistente consulta queda en manos de su proveedor (Anthropic u OpenAI) y se rige por las
            políticas de ese servicio. Más detalles en nuestra{" "}
            <Link href="/privacy#asistentes-ia" className="font-semibold text-ink hover:underline">
              Política de Privacidad
            </Link>
            .
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8">
        <h2 className="text-2xl font-bold text-ink sm:text-3xl">Preguntas frecuentes</h2>
        <div className="mt-6 divide-y divide-hairline">
          {faqs.map((f) => (
            <details key={f.q} className="group py-4">
              <summary className="cursor-pointer list-none font-semibold text-ink">{f.q}</summary>
              <p className="mt-2 text-sm leading-relaxed text-body">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6 lg:px-8">
        <div className="rounded-2xl bg-ink px-6 py-12 text-center text-white sm:px-12">
          <h2 className="text-2xl font-bold sm:text-3xl">¿Todavía no tienes cuenta en Conexory?</h2>
          <p className="mx-auto mt-3 max-w-xl text-white/70">
            Créala gratis, publica tu primera propiedad y conéctala con tu asistente.
          </p>
          <Button asChild size="lg" className="mt-6 bg-white text-ink hover:bg-white/90">
            <Link href="/register">Crear cuenta gratis</Link>
          </Button>
        </div>
      </section>

      <Footer />
      <TrackPageview />
    </main>
  )
}
