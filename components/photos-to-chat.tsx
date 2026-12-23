import type { ReactNode } from "react"
import Image from "next/image"
import { Check } from "lucide-react"
import { cn } from "@/lib/utils"

const PHOTO = "/marketing/ficha-photo.jpg"

const CAMERA_ROLL: { focus: string; zoom: number; pick?: number }[] = [
  { focus: "30% 30%", zoom: 1, pick: 1 },
  { focus: "0% 45%", zoom: 2.4, pick: 2 },
  { focus: "52% 72%", zoom: 2.6 },
  { focus: "100% 100%", zoom: 2.2, pick: 3 },
  { focus: "28% 88%", zoom: 2.8 },
  { focus: "75% 82%", zoom: 3 },
  { focus: "50% 50%", zoom: 1.7 },
  { focus: "0% 100%", zoom: 2.6 },
  { focus: "100% 78%", zoom: 3.2 },
  { focus: "38% 40%", zoom: 2.2 },
  { focus: "60% 100%", zoom: 2.4 },
  { focus: "20% 60%", zoom: 1.8 },
  { focus: "85% 90%", zoom: 1.9 },
  { focus: "35% 100%", zoom: 1.5 },
  { focus: "10% 25%", zoom: 1.6 },
]

function Phone({ className, children }: { className: string; children: ReactNode }) {
  return (
    <div className={cn("absolute rounded-[2.25rem] bg-elevated p-2 shadow-2xl shadow-black/60 ring-1 ring-white/15", className)}>
      <div className="h-full overflow-hidden rounded-[1.75rem] bg-white">{children}</div>
    </div>
  )
}

function CameraRoll() {
  return (
    <>
      <p className="px-4 pt-5 pb-3 text-sm font-bold text-ink">3 fotos</p>
      <div className="grid grid-cols-3 gap-0.5">
        {CAMERA_ROLL.map(({ focus, zoom, pick }) => (
          <div key={focus} className="relative aspect-square overflow-hidden bg-canvas-soft">
            <Image
              src={PHOTO}
              alt=""
              fill
              sizes="256px"
              className={cn("object-cover", !pick && "opacity-45")}
              style={{ objectPosition: focus, transformOrigin: focus, transform: `scale(${zoom})` }}
            />
            {pick && (
              <span className="absolute right-1.5 bottom-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-white bg-ink text-[10px] font-bold text-white">
                {pick}
              </span>
            )}
          </div>
        ))}
      </div>
    </>
  )
}

function ClientChat() {
  return (
    <>
      <div className="flex items-center gap-2.5 border-b border-hairline px-4 pt-5 pb-3">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-canvas-soft text-xs font-bold text-ink">
          C
        </span>
        <p className="text-sm font-bold text-ink">Camila, clienta</p>
      </div>
      <div className="space-y-2.5 p-3 text-[13px] leading-snug">
        <p className="w-fit max-w-[85%] rounded-2xl rounded-bl-md bg-canvas-soft px-3 py-2 text-ink">
          Hola, ¿tienes algo en Laureles?
        </p>
        <div className="ml-auto w-[88%] overflow-hidden rounded-2xl rounded-br-md bg-ink text-white">
          <div className="relative aspect-[16/10]">
            <Image src={PHOTO} alt="" fill sizes="256px" className="object-cover object-[50%_65%]" />
          </div>
          <div className="px-3 pt-2.5 pb-2">
            <p className="text-base font-bold leading-tight">$580.000.000</p>
            <p className="mt-0.5 text-xs text-white/70">Apartamento en Laureles</p>
            <p className="mt-2 flex items-center justify-between text-[11px] text-white/70">
              conexory.com
              <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
            </p>
          </div>
        </div>
        <p className="w-fit max-w-[85%] rounded-2xl rounded-bl-md bg-canvas-soft px-3 py-2 text-ink">
          ¡Me encantó! ¿Lo vemos mañana?
        </p>
        <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-ink px-3 py-2 text-white">
          Claro, a las 10 te espero.
        </p>
      </div>
    </>
  )
}

export default function PhotosToChat() {
  return (
    <div className="grid overflow-hidden rounded-3xl bg-ink lg:grid-cols-[1fr_1.1fr]">
      <div className="px-6 pt-12 sm:px-12 lg:self-center lg:py-16 lg:pr-4 lg:pl-14">
        <h2 className="text-4xl font-bold leading-none text-white sm:text-5xl lg:text-6xl">
          De las fotos en tu celular <span className="block text-mute">al chat de tu cliente.</span>
        </h2>
        <p className="mt-6 max-w-sm text-lg leading-relaxed text-white/80">
          Tú eliges las fotos y pones el precio. Tu cliente recibe un link que se ve así.
        </p>
      </div>

      <div
        role="img"
        aria-label="Tres fotos elegidas en el celular del agente se convierten en un link con foto y precio en el chat de su clienta"
        className="relative mx-auto h-[29rem] w-full max-w-[21rem] sm:h-[31rem] sm:max-w-[31rem] lg:h-[34rem]"
      >
        <Phone className="top-24 left-0 h-[34rem] w-52 sm:top-28 sm:left-4 sm:w-60 lg:top-32">
          <CameraRoll />
        </Phone>
        <Phone className="top-10 right-0 h-[34rem] w-56 sm:right-4 sm:w-64 lg:top-14">
          <ClientChat />
        </Phone>
      </div>
    </div>
  )
}
