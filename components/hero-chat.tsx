"use client"

import { useEffect, useState, type ReactNode } from "react"
import Image from "next/image"
import { Check } from "lucide-react"
import { EXAMPLE_LISTING, EXAMPLE_PHOTOS } from "@/components/example-listing"
import PhoneFrame from "@/components/phone-frame"
import Scene from "@/components/scene"
import { cn } from "@/lib/utils"

type View = "before" | "after"

const VIEWS: { id: View; label: string }[] = [
  { id: "before", label: "Sin Conexory" },
  { id: "after", label: "Con Conexory" },
]

const BEFORE_MS = 4600

const { balcony, livingRoom, diningRoom, kitchen } = EXAMPLE_PHOTOS
const LOOSE_PHOTOS = [livingRoom, kitchen, balcony, diningRoom]

function Bubble({ mine = false, delay, children }: { mine?: boolean; delay: number; children: ReactNode }) {
  return (
    <p
      className={cn(
        "w-fit max-w-[85%] animate-fade-up rounded-2xl px-3 py-2",
        mine ? "ml-auto rounded-br-md bg-ink text-white" : "rounded-bl-md bg-canvas-soft text-ink"
      )}
      style={{ animationDelay: `${delay}ms` }}
    >
      {children}
    </p>
  )
}

function LoosePhotos() {
  return (
    <div className="ml-auto grid w-[80%] grid-cols-2 gap-0.5 overflow-hidden rounded-2xl rounded-br-md bg-ink p-0.5">
      {LOOSE_PHOTOS.map(({ src, label }, i) => (
        <div
          key={src}
          className="relative aspect-square animate-pop overflow-hidden rounded-lg"
          style={{ animationDelay: `${400 + i * 150}ms` }}
        >
          <Image src={src} alt={label} fill sizes="128px" priority={i === 0} className="object-cover" />
          {i === LOOSE_PHOTOS.length - 1 && (
            <span className="absolute inset-0 flex items-center justify-center bg-black/60 text-xl font-bold text-white">
              +11
            </span>
          )}
        </div>
      ))}
    </div>
  )
}

function LinkCard() {
  return (
    <div className="ml-auto w-[90%] animate-pop overflow-hidden rounded-2xl rounded-br-md bg-ink text-white [animation-delay:350ms]">
      <div className="relative aspect-[16/10]">
        <Image src={livingRoom.src} alt={livingRoom.label} fill sizes="256px" className="object-cover" />
      </div>
      <div className="px-3.5 pt-3 pb-2.5">
        <p className="text-lg font-bold leading-tight">{EXAMPLE_LISTING.price}</p>
        <p className="mt-0.5 text-xs text-white/80">{EXAMPLE_LISTING.name}</p>
        <p className="mt-0.5 text-xs text-white/80">95 m² · 3 hab. · 2 baños</p>
        <p className="mt-2.5 flex items-center justify-between text-[11px] text-white/70">
          conexory.com
          <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden />
        </p>
      </div>
    </div>
  )
}

export default function HeroChat() {
  const [view, setView] = useState<View>("before")
  const [autoplay, setAutoplay] = useState(false)
  const isAfter = view === "after"

  useEffect(() => {
    if (!autoplay) return
    const timer = setTimeout(() => {
      setView("after")
      setAutoplay(false)
    }, BEFORE_MS)
    return () => clearTimeout(timer)
  }, [autoplay])

  function choose(next: View) {
    setAutoplay(false)
    setView(next)
  }

  return (
    <Scene onPlay={() => setAutoplay(true)}>
      <div
        className={cn(
          "relative h-[38rem] overflow-clip rounded-[2rem] transition-colors duration-700",
          isAfter ? "bg-ink" : "bg-canvas-soft"
        )}
      >
        <div
          role="group"
          aria-label="Compara cómo compartes una propiedad"
          className="absolute inset-x-0 top-6 z-10 mx-auto flex w-fit rounded-full bg-white p-1 shadow-lg shadow-black/10"
        >
          {VIEWS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={view === id}
              onClick={() => choose(id)}
              className={cn(
                "h-11 rounded-full px-4 text-sm font-semibold transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink sm:px-5",
                view === id ? "bg-ink text-white" : "text-body hover:text-ink"
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <PhoneFrame className="absolute inset-x-0 top-24 mx-auto h-[40rem] w-80 max-w-[calc(100%-1.5rem)] shadow-black/25">
          <div className="flex items-center gap-2.5 border-b border-hairline px-4 pt-5 pb-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-canvas-soft text-xs font-bold text-ink">
              C
            </span>
            <p className="text-sm font-bold text-ink">Camila, clienta</p>
          </div>

          <div className="p-3 text-[13px] leading-snug">
            <Bubble delay={100}>Hola, ¿tienes algo en El Poblado?</Bubble>

            <div className="relative mt-2.5">
              <div
                aria-hidden={isAfter}
                className={cn(
                  "space-y-2.5 transition-[opacity,scale] duration-500 ease-in",
                  isAfter && "pointer-events-none scale-75 opacity-0"
                )}
              >
                <LoosePhotos />
                <Bubble delay={1400}>¿Qué precio tiene?</Bubble>
                <Bubble delay={2000} mine>
                  780 millones
                </Bubble>
                <Bubble delay={2600}>¿Cuántas habitaciones?</Bubble>
                <Bubble delay={3200}>¿Y en qué parte queda?</Bubble>
              </div>

              {isAfter && (
                <div className="absolute inset-x-0 top-0 space-y-2.5">
                  <LinkCard />
                  <Bubble delay={1300}>¡Me encantó! ¿Lo vemos mañana?</Bubble>
                  <Bubble delay={2100} mine>
                    Claro, a las 10 te espero.
                  </Bubble>
                </div>
              )}
            </div>
          </div>
        </PhoneFrame>
      </div>
    </Scene>
  )
}
