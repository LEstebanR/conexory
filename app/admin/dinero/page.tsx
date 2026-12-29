import type { Metadata } from "next"
import { appliesTo } from "@/lib/admin/expenses"
import { agentsToBreakEven, previousNote, withoutEmptyTail } from "@/lib/admin/history-view"
import { AGENT, getMonthlyHistory } from "@/lib/admin/metrics"
import { monthLabel, monthStart, recentMonths } from "@/lib/colombia-month"
import { formatCOP } from "@/lib/format"
import { PRO_PRICE_COP } from "@/lib/plans"
import { prisma } from "@/lib/prisma"
import { requireAdmin } from "@/lib/require-admin"
import { AdminPage, Empty, MonthTable, Panel, Stat, StatGrid } from "../admin-ui"
import ExpenseActions from "./expense-actions"
import ExpenseForm from "./expense-form"

export const metadata: Metadata = {
  title: "Dinero — Admin",
}

export default async function AdminMoneyPage() {
  await requireAdmin()

  const months = recentMonths(12)
  const [history, expenses, failedPayments, cancelled] = await Promise.all([
    getMonthlyHistory(12),
    prisma.expense.findMany({ orderBy: [{ startMonth: "desc" }, { createdAt: "desc" }] }),
    prisma.subscription.count({ where: { user: AGENT, status: "past_due" } }),
    prisma.subscription.count({
      where: { user: AGENT, OR: [{ status: "canceling" }, { endedAt: { gte: monthStart(months[0]) } }] },
    }),
  ])
  const [current, previous] = history

  return (
    <AdminPage title="Dinero">
      <StatGrid columns={3}>
        <Stat label="MRR" value={formatCOP(current.mrrCop)} note={previousNote(formatCOP(previous.mrrCop))} />
        <Stat label="Ingresos del mes" value={formatCOP(current.revenueCop)} note={previousNote(formatCOP(previous.revenueCop))} />
        <Stat label="Gastos del mes" value={formatCOP(current.expensesCop)} note={previousNote(formatCOP(previous.expensesCop))} />
        <Stat label="Pro que faltan para cubrir gastos" value={agentsToBreakEven(current.expensesCop, current.mrrCop, PRO_PRICE_COP)} />
        <Stat label="Pagos fallidos" value={failedPayments} />
        <Stat label="Cancelaciones del mes" value={cancelled} />
      </StatGrid>

      <Panel title="Mes a mes">
        <MonthTable
          rows={withoutEmptyTail(history)}
          monthLabel={monthLabel}
          columns={[
            { label: "Pro", value: (row) => row.payingAgents },
            { label: "MRR", value: (row) => formatCOP(row.mrrCop) },
            { label: "Ingresos", value: (row) => formatCOP(row.revenueCop) },
            { label: "Gastos", value: (row) => formatCOP(row.expensesCop) },
            { label: "Resultado", value: (row) => formatCOP(row.resultCop), strong: true },
          ]}
        />
      </Panel>

      <Panel title="Gastos">
        <ExpenseForm months={months.map((value) => ({ value, label: monthLabel(value) }))} />
        {expenses.length === 0 ? (
          <Empty>Todavía no hay gastos.</Empty>
        ) : (
          <ul className="divide-y divide-hairline border-t border-hairline">
            {expenses.map((expense) => (
              <li key={expense.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink truncate">{expense.name}</p>
                  <p className="text-xs text-body">
                    {expense.recurring
                      ? expense.endMonth
                        ? `Mensual, ${monthLabel(expense.startMonth)} a ${monthLabel(expense.endMonth)}`
                        : `Mensual desde ${monthLabel(expense.startMonth)}`
                      : monthLabel(expense.startMonth)}
                  </p>
                </div>
                <div className="text-right tabular-nums">
                  <p className="text-sm font-semibold text-ink">{formatCOP(expense.amountCop)}</p>
                  {expense.amountUsd && <p className="text-xs text-body">US$ {expense.amountUsd.toString()}</p>}
                </div>
                <ExpenseActions
                  id={expense.id}
                  name={expense.name}
                  canStop={expense.recurring && expense.endMonth === null && appliesTo(expense, months[0])}
                />
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </AdminPage>
  )
}
