"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import { createExpense } from "../actions"

const EMPTY = { name: "", amount: "", currency: "COP", rate: "", recurring: "true" }

export default function ExpenseForm({ months }: { months: { value: string; label: string }[] }) {
  const [values, setValues] = useState({ ...EMPTY, month: months[0].value })
  const [error, setError] = useState<string>()
  const [pending, startTransition] = useTransition()

  const field = (name: keyof typeof values) => ({
    name,
    value: values[name],
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setValues((current) => ({ ...current, [name]: event.target.value })),
  })

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    startTransition(async () => {
      const result = await createExpense({}, data)
      setError(result.error)
      if (!result.success) return
      setValues((current) => ({ ...EMPTY, month: current.month }))
      toast.success("Gasto agregado")
    })
  }

  return (
    <form onSubmit={submit} className="px-5 pb-5">
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3 items-end">
        <Field label="Gasto" className="col-span-2">
          <Input {...field("name")} placeholder="Vercel" maxLength={80} required />
        </Field>
        <Field label="Valor">
          <Input {...field("amount")} type="number" inputMode="decimal" min="0" step="any" required />
        </Field>
        <Field label="Moneda">
          <Select {...field("currency")}>
            <option value="COP">Pesos</option>
            <option value="USD">Dólares</option>
          </Select>
        </Field>
        {values.currency === "USD" && (
          <Field label="Pesos por dólar">
            <Input {...field("rate")} type="number" inputMode="decimal" min="0" step="any" required />
          </Field>
        )}
        <Field label="Se paga">
          <Select {...field("recurring")}>
            <option value="true">Cada mes</option>
            <option value="false">Una vez</option>
          </Select>
        </Field>
        <Field label={values.recurring === "true" ? "Desde" : "Mes"}>
          <Select {...field("month")}>
            {months.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="flex items-center gap-4 mt-4">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Agregando…" : "Agregar gasto"}
        </Button>
        {error && (
          <p role="alert" className="text-sm text-danger-600">
            {error}
          </p>
        )}
      </div>
    </form>
  )
}

function Field({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={className}>
      <span className="block text-xs font-medium text-body mb-1">{label}</span>
      {children}
    </label>
  )
}
