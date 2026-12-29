import Image from "next/image"
import { Check } from "lucide-react"
import { EXAMPLE_LISTING, EXAMPLE_PHOTOS } from "@/components/example-listing"
import PhoneFrame from "@/components/phone-frame"
import Scene from "@/components/scene"
import TrackedLink from "@/components/tracked-link"
import TypingDots from "@/components/typing-dots"
import { Button } from "@/components/ui/button"
import { EXAMPLE_PROPERTY_PATH } from "@/lib/urls"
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
  { photo: diningRoom, focus: "50% 30%", zoom: 1.5 },
  { photo: livingRoom, focus: "30% 30%", zoom: 1.6 },
  { photo: kitchen, focus: "10% 20%", zoom: 1.5 },
]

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
              <span
                className="absolute right-1.5 bottom-1.5 flex h-5 w-5 animate-pop items-center justify-center rounded-full border border-white bg-ink text-[10px] font-bold text-white"
                style={{ animationDelay: `${500 + pick * 350}ms` }}
              >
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
        <p className="w-fit max-w-[85%] animate-fade-up rounded-2xl rounded-bl-md bg-canvas-soft px-3 py-2 text-ink [animation-delay:200ms]">
          Hola, ¿tienes algo en El Poblado?
        </p>
        <div className="ml-auto w-[88%] animate-fade-up overflow-hidden rounded-2xl rounded-br-md bg-ink text-white [animation-delay:2100ms]">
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
        <div className="relative">
          <TypingDots className="absolute top-0 left-0 [animation-delay:2900ms]" />
          <p className="w-fit max-w-[85%] animate-fade-up rounded-2xl rounded-bl-md bg-canvas-soft px-3 py-2 text-ink [animation-delay:3900ms]">
            ¡Me encantó! ¿Lo vemos mañana?
          </p>
        </div>
        <p className="ml-auto w-fit max-w-[85%] animate-fade-up rounded-2xl rounded-br-md bg-ink px-3 py-2 text-white [animation-delay:4700ms]">
          Claro, a las 10 te espero.
        </p>
      </div>
    </>
  )
}

export default function PhotosToChat() {
  return (
    <div className="grid overflow-clip rounded-3xl bg-ink lg:grid-cols-[1fr_1.1fr]">
      <div className="px-6 pt-12 sm:px-12 lg:self-center lg:py-16 lg:pr-4 lg:pl-14">
        <h2 className="text-4xl font-bold leading-none text-white sm:text-5xl lg:text-6xl">
          De las fotos en tu celular <span className="block text-mute">al chat de tu cliente.</span>
        </h2>
        <p className="mt-6 max-w-sm text-lg leading-relaxed text-white/80">
          Tu cliente recibe la foto, el precio y tu contacto en un solo link. Lo abre sin registrarse.
        </p>
        <Button size="lg" variant="secondary" className="mt-8 border-0" asChild>
          <TrackedLink href={EXAMPLE_PROPERTY_PATH} cta="example_property" location="features">
            Mira cómo la ve tu cliente
          </TrackedLink>
        </Button>
      </div>

      <div
        role="img"
        aria-label="Tres fotos elegidas en el celular del agente se convierten en un link con foto y precio en el chat de su clienta"
        className="mx-auto w-full max-w-[21rem] sm:max-w-[31rem]"
      >
        <Scene className="relative h-[32rem] lg:h-[34rem]">
          <PhoneFrame className="absolute top-24 left-0 h-[34rem] w-52 sm:top-28 sm:left-4 sm:w-60 lg:top-32">
            <CameraRoll />
          </PhoneFrame>
          <PhoneFrame className="absolute top-10 right-0 h-[34rem] w-56 sm:right-4 sm:w-64 lg:top-14">
            <ClientChat />
          </PhoneFrame>
        </Scene>
      </div>
    </div>
  )
}
