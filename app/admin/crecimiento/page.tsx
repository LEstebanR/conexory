import type { Metadata } from "next"
import Link from "next/link"
import { orDash, percent, previousNote, withoutEmptyTail } from "@/lib/admin/history-view"
import { AGENT, getMonthlyHistory } from "@/lib/admin/metrics"
import { getTopPages, getTrafficSources, hasPostHogQueries, type NamedCount } from "@/lib/admin/posthog"
import { parseSignupSource, SIGNUP_SOURCE_LABELS } from "@/lib/attribution"
import { monthLabel } from "@/lib/colombia-month"
import { prisma } from "@/lib/prisma"
import { requireAdmin } from "@/lib/require-admin"
import { AdminPage, BarList, Empty, MonthTable, Panel, Stat, StatGrid } from "../admin-ui"

export const metadata: Metadata = {
  title: "Crecimiento — Admin",
}

export default async function AdminGrowthPage() {
  await requireAdmin()

  const [history, sources, pages, signupSources, aiAgents, referred] = await Promise.all([
    getMonthlyHistory(12),
    getTrafficSources(),
    getTopPages(),
    prisma.user.groupBy({ by: ["signupSource"], where: AGENT, _count: { _all: true } }),
    prisma.user.count({ where: { ...AGENT, oauthConsents: { some: {} } } }),
    prisma.user.count({ where: { ...AGENT, referredById: { not: null } } }),
  ])
  const [current, previous] = history
  const signups = signupSources
    .map(({ signupSource, _count }) => {
      const source = parseSignupSource(signupSource)
      return { label: source ? SIGNUP_SOURCE_LABELS[source] : "Otro", value: _count._all }
    })
    .sort((a, b) => b.value - a.value)

  return (
    <AdminPage title="Crecimiento">
      <StatGrid>
        <Stat label="Visitas al inicio" value={orDash(current.landingVisits)} note={previousNote(previous.landingVisits)} />
        <Stat label="Visitas a propiedades" value={current.visits} note={previousNote(previous.visits)} />
        <Stat label="Agentes con IA conectada" value={aiAgents} />
        <Stat label="Agentes referidos" value={referred} />
      </StatGrid>

      <Panel title="Mes a mes">
        <MonthTable
          rows={withoutEmptyTail(history)}
          monthLabel={monthLabel}
          columns={[
            { label: "Visitas al inicio", value: (row) => orDash(row.landingVisits) },
            { label: "Clics en registrarse", value: (row) => orDash(row.signupClicks) },
            { label: "Registros", value: (row) => row.signups },
            { label: "Registros por visita", value: (row) => percent(row.signups, row.landingVisits), strong: true },
            { label: "Visitas a propiedades", value: (row) => row.visits },
          ]}
        />
      </Panel>

      <div className="grid lg:grid-cols-2 gap-6">
        <Panel title="De dónde llegan, 30 días">
          <Traffic items={sources} />
        </Panel>
        <Panel title="Qué páginas ven, 30 días">
          <Traffic items={pages} />
        </Panel>
        <Panel
          title="Origen de los registros"
          className="lg:col-span-2"
          action={
            <Link href="/admin/referidos" className="text-sm font-medium text-ink underline underline-offset-4">
              Ver referidos
            </Link>
          }
        >
          {signups.length > 0 ? <BarList items={signups} /> : <Empty>Todavía no hay registros.</Empty>}
        </Panel>
      </div>
    </AdminPage>
  )
}

function Traffic({ items }: { items: NamedCount[] | null }) {
  if (!hasPostHogQueries()) return <Empty>Falta conectar PostHog.</Empty>
  if (!items) return <Empty>PostHog no respondió.</Empty>
  if (items.length === 0) return <Empty>Sin visitas.</Empty>
  return <BarList items={items.map(({ name, count }) => ({ label: name, value: count }))} />
}
