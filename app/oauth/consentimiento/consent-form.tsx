"use client"

import { useActionState } from "react"
import { Button } from "@/components/ui/button"
import { consentAction } from "./actions"

export function ConsentForm({ oauthQuery }: { oauthQuery: string }) {
  const [state, formAction, isPending] = useActionState(consentAction, {})

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="oauth_query" value={oauthQuery} />
      {state.error && (
        <p className="text-sm text-danger-700 font-medium bg-danger-50 border border-danger-200 rounded-xl px-4 py-2.5">
          {state.error}
        </p>
      )}
      <Button
        type="submit"
        name="accept"
        value="true"
        size="lg"
        disabled={isPending}
        className="w-full h-12 disabled:opacity-60"
      >
        Permitir acceso
      </Button>
      <Button
        type="submit"
        name="accept"
        value="false"
        variant="secondary"
        size="lg"
        disabled={isPending}
        className="w-full h-12 disabled:opacity-60"
      >
        Cancelar
      </Button>
    </form>
  )
}
