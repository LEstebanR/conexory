import type { Metadata } from "next"
import Image from "next/image"
import { headers } from "next/headers"
import { Compass, EllipsisVertical, Globe, Share, SquarePlus, Smartphone, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { SUPPORT_EMAIL } from "@/lib/urls"

export const metadata: Metadata = {
  title: "Instala la app",
}

type Step = { icon: LucideIcon; title: string; text: string }
type Phone = { id: string; name: string; browser: string; steps: Step[] }

const IPHONE: Phone = {
  id: "iphone",
  name: "iPhone",
  browser: "Safari",
  steps: [
    { icon: Compass, title: "Abre Conexory en Safari", text: "Entra a conexory.com e inicia sesión." },
    {
      icon: Share,
      title: "Toca «Compartir»",
      text: "Es el cuadrado con una flecha hacia arriba. Si no lo ves, abre primero el menú que está junto a la dirección.",
    },
    {
      icon: SquarePlus,
      title: "Elige «Agregar a Inicio»",
      text: "Baja en la lista hasta encontrarlo. Si no aparece, toca «Editar acciones» al final y agrégalo.",
    },
    {
      icon: Smartphone,
      title: "Toca «Agregar»",
      text: "Si ves «Abrir como app web», déjalo activado para que abra en pantalla completa.",
    },
  ],
}

const ANDROID: Phone = {
  id: "android",
  name: "Android",
  browser: "Chrome",
  steps: [
    { icon: Globe, title: "Abre Conexory en Chrome", text: "Entra a conexory.com e inicia sesión." },
    { icon: EllipsisVertical, title: "Abre el menú", text: "Toca los tres puntos, arriba a la derecha." },
    {
      icon: SquarePlus,
      title: "Elige «Agregar a la pantalla principal»",
      text: "En algunos celulares dice «Instalar app».",
    },
    { icon: Smartphone, title: "Toca «Instalar»", text: "El ícono de Conexory queda junto a tus otras apps." },
  ],
}

const NOTES = [
  { q: "¿Tengo que entrar otra vez?", a: "Puede que te pida iniciar sesión la primera vez que la abras." },
  { q: "¿Tengo que actualizarla?", a: "No. Siempre abre la versión más reciente, y necesita internet para funcionar." },
  { q: "¿Cómo la quito?", a: "Mantén presionado el ícono y elimínalo. Tu cuenta y tus propiedades no se borran." },
]

function HomeScreenMock() {
  return (
    <div aria-hidden className="mx-auto h-72 w-64 overflow-clip rounded-t-[2.5rem] border-[6px] border-b-0 border-elevated bg-canvas-soft px-5 pt-9">
      <div className="grid grid-cols-4 gap-x-3 gap-y-5">
        {Array.from({ length: 12 }, (_, i) =>
          i === 5 ? (
            <div key={i} className="relative animate-pop [animation-delay:400ms]">
              <Image src="/icon-192.png" alt="" width={96} height={96} className="aspect-square w-full rounded-xl shadow-lg shadow-black/25" />
              <span className="absolute top-full left-1/2 mt-1 -translate-x-1/2 text-[9px] font-semibold text-ink">Conexory</span>
            </div>
          ) : (
            <div key={i} className="aspect-square rounded-xl bg-surface-pressed" />
          )
        )}
      </div>
    </div>
  )
}

function PhoneSteps({ phone: { id, name, browser, steps } }: { phone: Phone }) {
  return (
    <section id={id} className="scroll-mt-20 rounded-3xl border border-hairline bg-white p-6 sm:p-8">
      <h2 className="text-2xl font-bold text-ink">{name}</h2>
      <p className="mt-1 text-sm text-body">Con {browser}</p>
      <ol className="mt-6 space-y-6">
        {steps.map(({ icon: Icon, title, text }, i) => (
          <li key={title} className="flex gap-4">
            <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-full bg-ink text-white">
              <Icon className="size-5" strokeWidth={1.75} />
            </span>
            <div>
              <h3 className="text-base font-bold text-ink">
                {i + 1}. {title}
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-body">{text}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}

export default async function InstallAppPage() {
  const userAgent = (await headers()).get("user-agent") ?? ""
  const phones = /android/i.test(userAgent) ? [ANDROID, IPHONE] : [IPHONE, ANDROID]

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 p-4 sm:p-6 lg:p-10">
      <section className="grid items-end gap-8 overflow-clip rounded-3xl bg-ink px-6 pt-8 sm:px-10 md:grid-cols-[1.2fr_1fr]">
        <div className="md:self-center md:pb-8">
          <h1 className="text-4xl leading-none font-bold text-white text-balance sm:text-5xl">Lleva Conexory en tu celular</h1>
          <p className="mt-4 max-w-md leading-relaxed text-white/80">
            Agrégala a tu pantalla de inicio y ábrela con un toque, en pantalla completa. No tienes que descargarla de una tienda.
          </p>
          <div className="mt-6 flex flex-wrap gap-3 lg:hidden">
            {phones.map(({ id, name }) => (
              <Button key={id} variant="secondary" className="border-0" asChild>
                <a href={`#${id}`}>Pasos para {name}</a>
              </Button>
            ))}
          </div>
        </div>
        <HomeScreenMock />
      </section>

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
        {phones.map((phone) => (
          <PhoneSteps key={phone.id} phone={phone} />
        ))}
      </div>

      <dl className="mt-10 grid gap-6 md:grid-cols-3">
        {NOTES.map(({ q, a }) => (
          <div key={q}>
            <dt className="font-bold text-ink">{q}</dt>
            <dd className="mt-1 text-sm leading-relaxed text-body">{a}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-8 text-sm text-body">
        ¿No te funcionó? Escríbenos a{" "}
        <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold text-ink hover:underline">
          {SUPPORT_EMAIL}
        </a>
        .
      </p>
    </main>
  )
}
