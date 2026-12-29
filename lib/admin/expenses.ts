import { z } from "zod"

const MAX_AMOUNT_COP = 1_000_000_000

export type ExpenseMonths = {
  amountCop: number
  recurring: boolean
  startMonth: string
  endMonth: string | null
}

export const ExpenseSchema = z
  .object({
    name: z.string().trim().min(1, "Escribe el nombre del gasto.").max(80, "El nombre es muy largo."),
    amount: z.coerce.number("Escribe el valor.").positive("Escribe el valor."),
    currency: z.enum(["COP", "USD"]),
    rate: z.coerce.number().positive().optional().catch(undefined),
    recurring: z.enum(["true", "false"]).transform((value) => value === "true"),
    month: z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/, "Elige el mes."),
  })
  .transform((input, ctx) => {
    if (input.currency === "USD" && !input.rate) {
      ctx.addIssue({ code: "custom", message: "Escribe a cuánto está el dólar." })
      return z.NEVER
    }
    const amountCop = Math.round(input.currency === "USD" ? input.amount * input.rate! : input.amount)
    if (amountCop < 1 || amountCop > MAX_AMOUNT_COP) {
      ctx.addIssue({ code: "custom", message: "Revisa el valor." })
      return z.NEVER
    }
    return {
      name: input.name,
      amountCop,
      amountUsd: input.currency === "USD" ? input.amount : null,
      recurring: input.recurring,
      startMonth: input.month,
    }
  })

export function appliesTo(expense: ExpenseMonths, month: string): boolean {
  if (!expense.recurring) return expense.startMonth === month
  return expense.startMonth <= month && (expense.endMonth === null || expense.endMonth >= month)
}

export function expensesInMonth(expenses: ExpenseMonths[], month: string): number {
  return expenses.filter((expense) => appliesTo(expense, month)).reduce((sum, { amountCop }) => sum + amountCop, 0)
}
