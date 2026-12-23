"use client"

import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { CardTokenForm } from "./card-token-form"
import { changeCardAction } from "./actions"
import { PRO_PRICE_COP } from "@/lib/plans"

export function ChangeCardForm({ email }: { email: string }) {
  const router = useRouter()

  return (
    <CardTokenForm
      email={email}
      amount={PRO_PRICE_COP}
      revealLabel="Cambiar tarjeta"
      modalTitle="Nueva tarjeta"
      submitLabel="Guardar tarjeta"
      submittingLabel="Guardando…"
      errorMessage="No pudimos actualizar la tarjeta. Intenta de nuevo."
      onTokenize={changeCardAction}
      onSuccess={() => {
        toast.success("Tarjeta actualizada")
        router.refresh()
      }}
    />
  )
}
