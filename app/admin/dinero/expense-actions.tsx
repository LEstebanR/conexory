"use client"

import { useState, useTransition } from "react"
import { Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { deleteExpense, stopExpense } from "../actions"

export default function ExpenseActions({ id, name, canStop }: { id: string; name: string; canStop: boolean }) {
  const [confirming, setConfirming] = useState(false)
  const [pending, startTransition] = useTransition()

  function run(action: typeof stopExpense) {
    startTransition(async () => {
      const result = await action(id)
      if (!result.success) toast.error(result.error)
      setConfirming(false)
    })
  }

  if (!confirming)
    return (
      <Button variant="ghost" size="icon" aria-label={`Quitar ${name}`} onClick={() => setConfirming(true)}>
        <Trash2 className="w-4 h-4" />
      </Button>
    )

  return (
    <div className="flex w-full flex-wrap justify-end gap-2 sm:w-auto">
      {canStop && (
        <Button variant="secondary" size="sm" disabled={pending} onClick={() => run(stopExpense)}>
          Terminar este mes
        </Button>
      )}
      <Button variant="destructive-soft" size="sm" disabled={pending} onClick={() => run(deleteExpense)}>
        Borrar
      </Button>
      <Button variant="ghost" size="sm" disabled={pending} onClick={() => setConfirming(false)}>
        Cancelar
      </Button>
    </div>
  )
}
