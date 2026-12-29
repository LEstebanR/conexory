import type { Metadata } from "next"
import Link from "next/link"
import { buildAlerts } from "@/lib/admin/alerts"
import { countSegments } from "@/lib/admin/agents"
import { orDash, percent, previousNote, withoutEmptyTail } from "@/lib/admin/history-view"
import { AGENT, getFunnel, getMonthlyHistory } from "@/lib/admin/metrics"
import { getErrorGroups } from "@/lib/admin/posthog"
import { monthLabel } from "@/lib/colombia-month"
import { formatCOP } from "@/lib/format"
import { prisma } from "@/lib/prisma"
import { requireAdmin } from "@/lib/require-admin"
import { cn } from "@/lib/utils"
import { AdminPage, BarList, MonthTable, Panel, Stat, StatGrid } from "./admin-ui"

export const metadata: Metadata = {
  title: "Admin",
}

export default async function AdminSummaryPage() {
  await requireAdmin()

  const [history, funnel, segments, errors, failedPayments, pendingFeedback, lastSignup] = await Promise.all([
    getMonthlyHistory(12),
    getFunnel(),
    countSegments(),
    getErrorGroups(),
    prisma.subscription.count({ where: { user: AGENT, status: "past_due" } }),
    prisma.feedback.count({ where: { resolvedAt: null } }),
    prisma.user.findFirst({ where: AGENT, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
  ])
  const [current, previous] = history
  const alerts = buildAlerts({
    lastSignupAt: lastSignup?.createdAt ?? null,
    failedPayments,
    errors: errors?.reduce((sum, { count }) => sum + count, 0) ?? 0,
    pendingFeedback,
    atLimit: segments["en-el-limite"],
    notShared: segments["sin-compartir"],
  })

  return (
    <AdminPage title="Resumen">
      {alerts.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {alerts.map(({ text, href, urgent }) => (
            <li key={text}>
              <Link
                href={href}
                className={cn(
                  "inline-flex items-center h-9 px-4 rounded-full border text-sm font-medium transition-colors",
                  urgent
                    ? "bg-danger-50 border-danger-200 text-danger-700 hover:bg-danger-100"
                    : "bg-warning-50 border-warning-200 text-warning-800 hover:bg-warning-100",
                )}
              >
                {text}
              </Link>
            </li>
          ))}
        </ul>
      )}

      <StatGrid>
        <Stat label="Registros" value={current.signups} note={previousNote(previous.signups)} />
        <Stat label="Agentes activos" value={orDash(current.activeAgents)} note={previousNote(previous.activeAgents)} />
        <Stat label="MRR" value={formatCOP(current.mrrCop)} note={previousNote(formatCOP(previous.mrrCop))} />
        <Stat label="Resultado" value={formatCOP(current.resultCop)} note={previousNote(formatCOP(previous.resultCop))} />
      </StatGrid>

      <Panel title="Mes a mes">
        <MonthTable
          rows={withoutEmptyTail(history)}
          monthLabel={monthLabel}
          columns={[
            { label: "Registros", value: (row) => row.signups },
            { label: "Crearon", value: (row) => row.created },
            { label: "Compartieron", value: (row) => row.shared },
            { label: "Activos", value: (row) => orDash(row.activeAgents) },
            { label: "Visitas a propiedades", value: (row) => row.visits },
            { label: "Pro", value: (row) => row.payingAgents },
            { label: "Resultado", value: (row) => formatCOP(row.resultCop), strong: true },
          ]}
        />
      </Panel>

      <Panel title="Del registro al pago">
        <BarList
          items={[
            { label: "Se registraron", value: funnel.signups },
            { label: "Crearon una propiedad", value: funnel.created, note: percent(funnel.created, funnel.signups) },
            { label: "La compartieron", value: funnel.shared, note: percent(funnel.shared, funnel.signups) },
            { label: "Pagan Pro", value: funnel.paying, note: percent(funnel.paying, funnel.signups) },
          ]}
        />
      </Panel>
    </AdminPage>
  )
}
