import Link from "next/link"
import { Phone } from "lucide-react"
import { Button } from "@/components/ui/button"
import DismissWhatsappButton from "../../dismiss-whatsapp-button"

export default function MissingPhoneNotice({ hasPhone }: { hasPhone: boolean }) {
  return (
    <div className="mb-4 flex flex-col sm:flex-row sm:items-center gap-4 rounded-2xl border border-warning-200 bg-warning-50 px-5 py-4">
      <div className="flex flex-1 min-w-0 items-start gap-3">
        <span className="inline-flex w-10 h-10 flex-shrink-0 items-center justify-center rounded-xl bg-warning-100">
          <Phone className="w-5 h-5 text-warning-500" strokeWidth={1.75} />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-bold text-warning-900">Tu ficha no tiene botón de WhatsApp</p>
          <p className="text-xs text-warning-700 mt-0.5">
            {hasPhone
              ? "Tus clientes solo pueden llamarte. Si tu número también es WhatsApp, márcalo en Configuración para que te escriban con un toque."
              : "Sin teléfono, tus clientes solo pueden escribirte por correo. Agrega tu WhatsApp en Configuración para que te contacten con un toque."}
          </p>
        </div>
      </div>
      <div className="flex flex-shrink-0 flex-wrap items-center justify-end gap-2">
        <DismissWhatsappButton />
        <Button size="sm" asChild>
          <Link href="/dashboard/settings#phone">{hasPhone ? "Ir a Configuración" : "Agregar mi WhatsApp"}</Link>
        </Button>
      </div>
    </div>
  )
}
