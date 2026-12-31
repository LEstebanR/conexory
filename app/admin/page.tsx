import type { Metadata } from "next"
import Link from "next/link"
import { buildAlerts } from "@/lib/admin/alerts"
import { countSegments, getAgentTotals, SEGMENTS, type Segment } from "@/lib/admin/agents"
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

const PENDING_SEGMENTS: Segment[] = ["sin-propiedad", "sin-compartir", "en-el-limite", "inactivos"]

export default async function AdminSummaryPage() {
  await requireAdmin()

  const [history, funnel, agents, segments, errors, failedPayments, pendingFeedback, lastSignup] = await Promise.all([
    getMonthlyHistory(12),
    getFunnel(),
    getAgentTotals(),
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
        <Stat label="Agentes en total" value={agents.total} note={`+${current.signups} este mes`} />
        <Stat label="Nuevos en 7 días" value={agents.recent} note={`${agents.previousRecent} los 7 días anteriores`} />
        <Stat
          label="Con propiedades activas"
          value={agents.withActiveProperty}
          note={`${percent(agents.withActiveProperty, agents.total)} del total`}
        />
        <Stat label="Con plan Pro" value={agents.pro} note={`${percent(agents.pro, agents.total)} del total`} />
      </StatGrid>

      <StatGrid>
        <Stat label="Registros del mes" value={current.signups} note={previousNote(previous.signups)} />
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

      <div className="grid lg:grid-cols-2 gap-6">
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
        <Panel
          title="Dónde se quedan"
          action={
            <Link href="/admin/usuarios" className="text-sm font-medium text-ink underline underline-offset-4">
              Ver agentes
            </Link>
          }
        >
          <BarList
            items={PENDING_SEGMENTS.map((segment) => ({
              label: SEGMENTS[segment],
              value: segments[segment],
              note: percent(segments[segment], agents.total),
              href: `/admin/usuarios?estado=${segment}`,
            }))}
          />
        </Panel>
      </div>
    </AdminPage>
  )
}
