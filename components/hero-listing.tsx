"use client"

import { useEffect, useState } from "react"
import Image from "next/image"
import { Bath, BedDouble, Car, ChevronLeft, ChevronRight, MapPin, Pause, Play, Ruler } from "lucide-react"
import { EXAMPLE_LISTING, EXAMPLE_PHOTOS } from "@/components/example-listing"
import { cn } from "@/lib/utils"

const SLIDE_MS = 4000

const photos = Object.values(EXAMPLE_PHOTOS)

const features = [
  { icon: Ruler, value: "95", label: "m²" },
  { icon: BedDouble, value: "3", label: "Habitaciones" },
  { icon: Bath, value: "2", label: "Baños" },
  { icon: Car, value: "1", label: "Parqueadero" },
]

const roundButton =
  "flex items-center justify-center rounded-full bg-black/55 text-white transition-colors hover:bg-black/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"

function PhotoCarousel() {
  const [current, setCurrent] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [held, setHeld] = useState(false)

  useEffect(() => {
    if (!playing || held || matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const timer = setTimeout(() => setCurrent((i) => (i + 1) % photos.length), SLIDE_MS)
    return () => clearTimeout(timer)
  }, [current, playing, held])

  function goTo(index: number) {
    setPlaying(false)
    setCurrent((index + photos.length) % photos.length)
  }

  return (
    <div
      role="group"
      aria-roledescription="carrusel"
      aria-label="Fotos de la propiedad de ejemplo"
      className="relative aspect-[4/3] overflow-hidden bg-canvas-soft"
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      {photos.map(({ src, label }, i) => (
        <Image
          key={src}
          src={src}
          alt={label}
          aria-hidden={i !== current}
          fill
          sizes="(max-width: 640px) 320px, 384px"
          priority={i === 0}
          className={cn(
            "object-cover transition-[opacity,scale] duration-700 ease-out motion-reduce:transition-none",
            i === current ? "scale-100 opacity-100" : "scale-105 opacity-0"
          )}
        />
      ))}

      <span className="absolute top-3 left-3 rounded-full bg-black/55 px-3 py-1 text-xs font-semibold text-white">
        {photos[current].label}
      </span>
      <span className="absolute top-3 right-3 rounded-full bg-black/55 px-3 py-1 text-xs font-semibold text-white tabular-nums">
        {current + 1} / {photos.length}
      </span>

      <button
        type="button"
        onClick={() => goTo(current - 1)}
        aria-label="Foto anterior"
        className={cn(roundButton, "absolute top-1/2 left-3 h-11 w-11 -translate-y-1/2")}
      >
        <ChevronLeft className="h-5 w-5" />
      </button>
      <button
        type="button"
        onClick={() => goTo(current + 1)}
        aria-label="Foto siguiente"
        className={cn(roundButton, "absolute top-1/2 right-3 h-11 w-11 -translate-y-1/2")}
      >
        <ChevronRight className="h-5 w-5" />
      </button>

      <div className="absolute bottom-1.5 left-1/2 flex -translate-x-1/2">
        {photos.map(({ src, label }, i) => (
          <button
            key={src}
            type="button"
            onClick={() => goTo(i)}
            aria-label={`Ver foto ${i + 1}: ${label}`}
            aria-current={i === current}
            className="flex h-7 min-w-6 items-center justify-center focus-visible:outline-2 focus-visible:outline-white"
          >
            <span
              className={cn(
                "h-1.5 rounded-full shadow-sm shadow-black/40 transition-all duration-300",
                i === current ? "w-5 bg-white" : "w-1.5 bg-white/70"
              )}
            />
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => {
          setPlaying(!playing)
          setHeld(false)
        }}
        aria-label={playing ? "Pausar fotos" : "Reproducir fotos"}
        className={cn(roundButton, "absolute right-3 bottom-3 h-8 w-8 motion-reduce:hidden")}
      >
        {playing ? <Pause className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current" />}
      </button>
    </div>
  )
}

export default function HeroListing() {
  return (
    <div className="overflow-hidden rounded-[2rem] border border-hairline bg-white shadow-2xl shadow-black/10">
      <PhotoCarousel />

      <div className="px-5 pt-5 pb-4">
        <p className="text-xl leading-snug font-bold text-ink">Apartamento con balcón y vista en El Poblado</p>
        <p className="mt-1.5 flex items-center gap-1.5 text-sm text-body">
          <MapPin className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} />
          El Poblado, Medellín
        </p>

        <div className="mt-4 flex flex-wrap items-baseline gap-x-3">
          <p className="text-3xl font-extrabold tracking-tight text-ink">{EXAMPLE_LISTING.price}</p>
          <p className="text-sm text-body line-through">{EXAMPLE_LISTING.previousPrice}</p>
        </div>
        <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
          <span className="rounded-full bg-ink px-3 py-1.5 text-white">Precio reducido</span>
          <span className="rounded-full bg-canvas-soft px-3 py-1.5 text-ink">Unidad cerrada</span>
        </div>
      </div>

      <dl className="grid grid-cols-4 divide-x divide-hairline border-y border-hairline py-3">
        {features.map(({ icon: Icon, value, label }) => (
          <div key={label} className="flex flex-col-reverse items-center px-1 text-center">
            <dt className="text-[11px] text-body">{label}</dt>
            <dd className="flex flex-col items-center gap-1 text-base font-bold text-ink">
              <Icon className="h-4 w-4 text-body" strokeWidth={1.75} aria-hidden />
              {value}
            </dd>
          </div>
        ))}
      </dl>

      <div className="p-4">
        <p className="flex h-12 items-center justify-center rounded-full bg-ink text-sm font-semibold text-white">
          Contactar por WhatsApp
        </p>
      </div>
    </div>
  )
}
