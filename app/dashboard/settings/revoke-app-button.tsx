"use client"

import { useState } from "react"
import { useFormStatus } from "react-dom"
import * as Dialog from "@radix-ui/react-dialog"
import { AlertTriangle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { revokeConnectedApp } from "./actions"

function ConfirmRevokeButton() {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" variant="destructive" className="flex-1" disabled={pending}>
      {pending ? "Revocando…" : "Sí, revocar"}
    </Button>
  )
}

export default function RevokeAppButton({ consentId, appName }: { consentId: string; appName: string }) {
  const [open, setOpen] = useState(false)

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <Button type="button" variant="outline" size="sm" aria-label={`Revocar acceso de ${appName}`}>
          Revocar
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm animate-fade-in" />
        <Dialog.Content className="fixed z-50 inset-0 flex flex-col items-center justify-center sm:block sm:inset-auto sm:top-1/2 sm:left-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 w-full sm:w-[calc(100%-2rem)] sm:max-w-sm bg-white rounded-none sm:rounded-2xl shadow-2xl shadow-black/10 p-7 sm:p-6 animate-fade-in">
          <div className="flex flex-col items-center text-center gap-4 w-full max-w-sm">
            <div className="w-12 h-12 rounded-2xl bg-danger-50 flex items-center justify-center flex-shrink-0">
              <AlertTriangle className="w-6 h-6 text-danger-600" strokeWidth={2} />
            </div>
            <div>
              <Dialog.Title className="text-base font-bold text-ink">¿Revocar el acceso de {appName}?</Dialog.Title>
              <Dialog.Description className="text-sm text-body mt-1.5 leading-relaxed">
                Dejará de tener acceso a tu cuenta de inmediato. Para volver a usarlo tendrás que conectarlo de nuevo
                desde tu asistente.
              </Dialog.Description>
            </div>
            <form action={revokeConnectedApp} className="flex gap-2 w-full pt-1">
              <input type="hidden" name="consentId" value={consentId} />
              <Dialog.Close asChild>
                <Button type="button" variant="secondary" className="flex-1">
                  Cancelar
                </Button>
              </Dialog.Close>
              <ConfirmRevokeButton />
            </form>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
