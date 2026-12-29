import type { Metadata } from "next"
import { getErrorGroups, hasPostHogQueries, POSTHOG_ERRORS_URL } from "@/lib/admin/posthog"
import { formatColombiaDate } from "@/lib/dates"
import { requireAdmin } from "@/lib/require-admin"
import { AdminPage, Empty, Panel } from "../admin-ui"

export const metadata: Metadata = {
  title: "Errores — Admin",
}

export default async function AdminErrorsPage() {
  await requireAdmin()
  const errors = await getErrorGroups()

  return (
    <AdminPage title="Errores">
      <Panel
        title="Últimos 7 días"
        action={
          <a
            href={POSTHOG_ERRORS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm font-medium text-ink underline underline-offset-4"
          >
            Abrir PostHog
          </a>
        }
      >
        {!hasPostHogQueries() ? (
          <Empty>Falta conectar PostHog.</Empty>
        ) : !errors ? (
          <Empty>PostHog no respondió.</Empty>
        ) : errors.length === 0 ? (
          <Empty>Sin errores.</Empty>
        ) : (
          <ul className="divide-y divide-hairline border-t border-hairline">
            {errors.map(({ type, message, count, lastSeen }) => (
              <li key={`${type}-${message}-${lastSeen}`} className="flex items-start gap-4 px-5 py-3">
                <span className="w-10 text-right text-sm font-bold text-ink tabular-nums">{count}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-ink line-clamp-2 break-words">{message}</p>
                  <p className="text-xs text-body mt-0.5">
                    {type}, {formatColombiaDate(lastSeen, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </AdminPage>
  )
}
