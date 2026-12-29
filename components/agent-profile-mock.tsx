import Image from "next/image"
import { Mail, MapPin, MessageCircle, Phone, Pin } from "lucide-react"
import { EXAMPLE_LISTING, EXAMPLE_PHOTOS } from "@/components/example-listing"
import PhoneFrame from "@/components/phone-frame"
import Scene from "@/components/scene"

const secondaryAction =
  "flex h-10 items-center justify-center gap-1.5 rounded-full border border-hairline-strong text-xs font-bold text-ink"

const properties = [
  { photo: EXAMPLE_PHOTOS.balcony, price: EXAMPLE_LISTING.price, name: EXAMPLE_LISTING.name, pinned: true },
  { photo: EXAMPLE_PHOTOS.livingRoom, price: "$640.000.000", name: "Apartamento en Laureles" },
  { photo: EXAMPLE_PHOTOS.kitchen, price: "$515.000.000", name: "Apartamento en Envigado" },
]

export default function AgentProfileMock() {
  return (
    <Scene className="h-[38rem] overflow-hidden rounded-2xl bg-canvas-soft px-4 pt-10 sm:pt-12">
      <PhoneFrame className="mx-auto h-[44rem] w-full max-w-[19rem] shadow-black/25">
        <div className="animate-peek [animation-delay:600ms]">
          <div className="flex flex-col items-center px-5 pt-7 text-center">
            <Image
              src="/marketing/agent-avatar.jpg"
              alt="Foto de perfil de Ana Restrepo"
              width={80}
              height={80}
              className="h-20 w-20 rounded-full object-cover shadow-md"
            />
            <p className="mt-3 font-display text-xl font-bold text-ink">Ana Restrepo</p>
            <p className="text-xs font-medium text-body">Asesor inmobiliario</p>
            <p className="mt-1.5 flex items-center gap-1 text-xs text-body">
              <MapPin className="h-3 w-3" strokeWidth={2} />
              Medellín, Antioquia
            </p>
            <p className="mt-3 text-xs leading-relaxed text-body">
              Te ayudo a encontrar o vender tu próximo hogar en Medellín.
            </p>
          </div>

          <div className="space-y-2 px-4 pt-5">
            <p className="flex h-10 items-center justify-center gap-2 rounded-full bg-ink text-xs font-bold text-white">
              <MessageCircle className="h-3.5 w-3.5" />
              Escríbeme por WhatsApp
            </p>
            <div className="grid grid-cols-2 gap-2">
              <p className={secondaryAction}>
                <Phone className="h-3.5 w-3.5" />
                Llamar
              </p>
              <p className={secondaryAction}>
                <Mail className="h-3.5 w-3.5" />
                Correo
              </p>
            </div>
          </div>

          <div className="px-4 pt-6">
            <p className="flex items-baseline justify-between text-sm font-bold text-ink">
              Propiedades disponibles
              <span className="text-xs text-body">{properties.length}</span>
            </p>
            <div className="mt-3 space-y-3">
              {properties.map(({ photo, price, name, pinned }) => (
                <div key={name} className="overflow-hidden rounded-2xl border border-hairline">
                  <div className="relative aspect-[16/10]">
                    <Image src={photo.src} alt={photo.label} fill sizes="256px" className="object-cover" />
                    {pinned && (
                      <span className="absolute top-2.5 left-2.5 flex items-center gap-1 rounded-full bg-ink px-2 py-1 text-[10px] font-bold text-white">
                        <Pin className="h-2.5 w-2.5" />
                        Destacada
                      </span>
                    )}
                  </div>
                  <div className="p-3.5">
                    <p className="text-base font-bold text-ink">{price}</p>
                    <p className="text-xs text-body">{name}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </PhoneFrame>
    </Scene>
  )
}
