import type { MonthRow } from "./metrics"

const NO_DATA = "—"

export const orDash = (value: number | null) => value ?? NO_DATA

export function percent(part: number | null, total: number | null): string {
  return part === null || !total ? NO_DATA : `${Math.round((part / total) * 100)} %`
}

export function previousNote(value: number | string | null | undefined): string | undefined {
  return value === null || value === undefined ? undefined : `${value} el mes pasado`
}

// Months before the product had anything to show are only noise.
export function withoutEmptyTail(rows: MonthRow[]): MonthRow[] {
  const isEmpty = ({ signups, visits, payingAgents, revenueCop, expensesCop, activeAgents, landingVisits }: MonthRow) =>
    !(signups || visits || payingAgents || revenueCop || expensesCop || activeAgents || landingVisits)
  let end = rows.length
  while (end > 1 && isEmpty(rows[end - 1])) end--
  return rows.slice(0, end)
}

export function agentsToBreakEven(expensesCop: number, mrrCop: number, priceCop: number): number {
  return Math.max(0, Math.ceil((expensesCop - mrrCop) / priceCop))
}
