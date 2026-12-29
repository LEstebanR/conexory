import Image, { type StaticImageData } from "next/image"
import Link from "next/link"
import { ExternalLink } from "lucide-react"
import CopyButton from "@/components/copy-button"
import { Button } from "@/components/ui/button"
import { MCP_RESOURCE_PATH } from "@/lib/oauth"
import { CLAUDE_DIRECTORY_URL, getAppUrl, SUPPORT_EMAIL } from "@/lib/urls"
import { cn } from "@/lib/utils"
import chatgptChat from "@/public/marketing/connect-ai/chatgpt-chat.png"
import chatgptForm from "@/public/marketing/connect-ai/chatgpt-form.png"
import chatgptMenu from "@/public/marketing/connect-ai/chatgpt-menu.png"
import consentChatgpt from "@/public/marketing/connect-ai/consent-chatgpt.png"
import consentClaude from "@/public/marketing/connect-ai/consent-claude.png"

const SERVER_URL = `${getAppUrl()}${MCP_RESOURCE_PATH}`

type Step = {
  title: string
  text: string
  link?: { href: string; label: string }
  copy?: { text: string; label: string }
  image?: { src: StaticImageData; alt: string }
}

const consentStep = (assistant: string, src: StaticImageData): Step => ({
  title: "Permite el acceso",
  text: "Entra a tu cuenta de Conexory, revisa los permisos y pulsa «Permitir acceso».",
  image: { src, alt: `Pantalla de Conexory con los permisos que pide ${assistant} y el botón Permitir acceso` },
})

const FIRST_QUESTION = "En un chat nuevo escribe: «¿Cuántas propiedades activas tengo en Conexory?»."

const assistants: { id: string; name: string; requirement: string; steps: Step[] }[] = [
  {
    id: "claude",
    name: "Claude",
    requirement: "Funciona en todos los planes. Hazlo desde un computador.",
    steps: [
      {
        title: "Agrega Conexory",
        text: "Abre Conexory en Claude y pulsa «Add» (agregar).",
        link: { href: CLAUDE_DIRECTORY_URL, label: "Abrir en Claude" },
      },
      consentStep("Claude", consentClaude),
      { title: "Haz tu primera pregunta", text: FIRST_QUESTION },
    ],
  },
  {
    id: "chatgpt",
    name: "ChatGPT",
    requirement: "Depende de tu plan de ChatGPT. Hazlo desde un computador.",
    steps: [
      {
        title: "Abre los complementos",
        text: "Pulsa «Agregar» y elige «Agregar servidor MCP personalizado». Si no aparece, tu plan no lo incluye.",
        link: { href: "https://chatgpt.com/plugins", label: "Abrir en ChatGPT" },
        image: { src: chatgptMenu, alt: "Menú Agregar de ChatGPT con la opción Agregar servidor MCP personalizado" },
      },
      {
        title: "Llena el formulario",
        text: "Escribe el nombre «Conexory» y pega esta dirección en «URL del servidor». Lee el aviso, marca «Entiendo y quiero continuar» y pulsa «Crear como complemento».",
        copy: { text: SERVER_URL, label: "Copiar dirección" },
        image: { src: chatgptForm, alt: "Formulario de ChatGPT con el nombre Conexory, la dirección del servidor y OAuth" },
      },
      consentStep("ChatGPT", consentChatgpt),
      {
        title: "Haz tu primera pregunta",
        text: FIRST_QUESTION,
        image: { src: chatgptChat, alt: "ChatGPT responde cuántas propiedades activas tiene la cuenta de Conexory" },
      },
    ],
  },
]

const examplePrompts = [
  "Publica un apartamento en arriendo en Laureles, Medellín: 3 habitaciones, 2 baños, 85 m², $2.800.000.",
  "¿Cuál de mis propiedades tuvo más visitas esta semana?",
  "Baja el precio de la casa de Envigado a $620.000.000.",
  "Escríbeme un mensaje de WhatsApp con el link del apartamento de Chapinero.",
]

const canSee = [
  "Tu nombre, tu plan y tu perfil público",
  "Tus propiedades, incluidas las ocultas",
  "Las visitas, los compartidos y los clics de contacto",
]

const canDo = [
  "Crear y editar propiedades",
  "Publicarlas, ocultarlas o borrarlas",
  "Agregar fotos desde el chat, solo en ChatGPT",
]

const cannotDo = [
  "Ver tu correo, tu contraseña o tus datos de pago",
  "Ver o cambiar las cuentas de otros agentes",
]

export const connectAiFaqs = [
  {
    q: "¿Tiene costo?",
    a: "Conexory no cobra por la conexión, ni siquiera en el plan gratuito. Claude y ChatGPT tienen sus propios planes y precios.",
  },
  {
    q: "¿Cómo quito el acceso?",
    a: "En Conexory entra a Configuración, busca «Apps conectadas» y pulsa «Revocar».",
  },
  {
    q: "¿Puede borrar una propiedad por error?",
    a: "Le pedimos que confirme contigo antes de borrar, pero puede equivocarse y el borrado no se puede deshacer. Si solo quieres que deje de verse, pídele que la oculte.",
  },
  {
    q: "¿Puedo usarlo desde el celular?",
    a: "Claude sí, después de conectarlo en un computador. ChatGPT solo funciona en la versión web.",
  },
  {
    q: "No me funciona. ¿Qué hago?",
    a: `Quita Conexory de tu asistente y agrégalo de nuevo. Si tu plan es de una empresa, pídele a tu administrador que lo active. Si sigue igual, escríbenos a ${SUPPORT_EMAIL}.`,
  },
]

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

export default function ConnectAiGuide({ heroClassName }: { heroClassName: string }) {
  return (
    <>
      <section className={cn("mx-auto max-w-6xl px-4 pb-16 sm:px-6 lg:px-8", heroClassName)}>
        <h1 className="max-w-3xl text-4xl font-bold tracking-tight text-ink sm:text-5xl">
          Conecta Conexory con Claude y ChatGPT
        </h1>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-body">
          Publica, edita y consulta tus propiedades desde un chat.
        </p>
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
                    {step.link && (
                      <Button asChild className="mt-4">
                        <a href={step.link.href} target="_blank" rel="noopener noreferrer">
                          {step.link.label}
                          <ExternalLink aria-hidden className="size-4" />
                          <span className="sr-only">(se abre en otra pestaña)</span>
                        </a>
                      </Button>
                    )}
                    {step.copy && (
                      <div className="mt-4 flex flex-col items-start gap-3 rounded-2xl bg-canvas-soft p-4">
                        <code className="break-all text-sm font-semibold text-ink">{step.copy.text}</code>
                        <CopyButton text={step.copy.text} label={step.copy.label} />
                      </div>
                    )}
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

      <section className="mx-auto max-w-6xl border-t border-hairline px-4 py-16 sm:px-6 lg:px-8">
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
            Lo que consulta el asistente también lo procesa su proveedor, Anthropic u OpenAI. Más detalles en la{" "}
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
          {connectAiFaqs.map((f) => (
            <details key={f.q} className="group py-4">
              <summary className="cursor-pointer list-none font-semibold text-ink">{f.q}</summary>
              <p className="mt-2 text-sm leading-relaxed text-body">{f.a}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  )
}
