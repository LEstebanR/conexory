import type { ReactNode } from "react"
import Image from "next/image"
import { Check } from "lucide-react"
import { EXAMPLE_LISTING, EXAMPLE_PHOTOS } from "@/components/example-listing"
import { cn } from "@/lib/utils"

const { balcony, livingRoom, diningRoom, kitchen } = EXAMPLE_PHOTOS

const CAMERA_ROLL: { photo: { src: string }; focus: string; zoom: number; pick?: number }[] = [
  { photo: balcony, focus: "50% 50%", zoom: 1, pick: 1 },
  { photo: livingRoom, focus: "60% 50%", zoom: 1, pick: 2 },
  { photo: diningRoom, focus: "80% 60%", zoom: 2 },
  { photo: kitchen, focus: "50% 50%", zoom: 1, pick: 3 },
  { photo: diningRoom, focus: "30% 50%", zoom: 1 },
  { photo: balcony, focus: "20% 45%", zoom: 2.2 },
  { photo: livingRoom, focus: "10% 70%", zoom: 2 },
  { photo: kitchen, focus: "85% 55%", zoom: 2.2 },
  { photo: livingRoom, focus: "95% 60%", zoom: 2 },
  { photo: balcony, focus: "90% 80%", zoom: 1.8 },
  { photo: diningRoom, focus: "10% 80%", zoom: 1.9 },
  { photo: kitchen, focus: "30% 40%", zoom: 2.4 },
  { photo: livingRoom, focus: "60% 75%", zoom: 2.4 },
  { photo: balcony, focus: "50% 20%", zoom: 1.6 },
  { photo: kitchen, focus: "60% 90%", zoom: 1.7 },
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
        {CAMERA_ROLL.map(({ photo, focus, zoom, pick }) => (
          <div key={`${photo.src} ${focus}`} className="relative aspect-square overflow-hidden bg-canvas-soft">
            <Image
              src={photo.src}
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
          Hola, ¿tienes algo en El Poblado?
        </p>
        <div className="ml-auto w-[88%] overflow-hidden rounded-2xl rounded-br-md bg-ink text-white">
          <div className="relative aspect-[16/10]">
            <Image src={balcony.src} alt="" fill sizes="256px" className="object-cover" />
          </div>
          <div className="px-3 pt-2.5 pb-2">
            <p className="text-base font-bold leading-tight">{EXAMPLE_LISTING.price}</p>
            <p className="mt-0.5 text-xs text-white/70">{EXAMPLE_LISTING.name}</p>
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
