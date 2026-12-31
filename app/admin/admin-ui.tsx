import Link from "next/link"
import { cn } from "@/lib/utils"
import AdminNav from "./admin-nav"

export function AdminPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex-1 p-6 lg:p-10 max-w-5xl w-full mx-auto">
      <div className="mb-8">
        <p className="text-sm font-medium text-body mb-1">Admin</p>
        <h1 className="text-3xl sm:text-4xl font-bold text-ink">{title}</h1>
      </div>
      <AdminNav />
      <div className="flex flex-col gap-6">{children}</div>
    </div>
  )
}

export function StatGrid({ columns = 4, children }: { columns?: 3 | 4; children: React.ReactNode }) {
  return <dl className={cn("grid grid-cols-2 gap-3", columns === 3 ? "lg:grid-cols-3" : "lg:grid-cols-4")}>{children}</dl>
}

export function Stat({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return (
    <div className="row-span-3 grid grid-rows-subgrid gap-y-0 bg-white rounded-2xl border border-hairline p-4 sm:p-5 min-w-0">
      <dt className="text-sm text-body">{label}</dt>
      <dd className="mt-1 text-xl sm:text-3xl font-bold text-ink tabular-nums tracking-tight">{value}</dd>
      {note && <dd className="mt-1 text-xs text-body tabular-nums">{note}</dd>}
    </div>
  )
}

export function Panel({
  title,
  action,
  className,
  children,
}: {
  title: string
  className?: string
  action?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section className={cn("bg-white rounded-2xl border border-hairline overflow-hidden min-w-0", className)}>
      <div className="flex items-center justify-between gap-4 px-5 pt-5 pb-3">
        <h2 className="text-base font-bold text-ink">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="px-5 pb-5 text-sm text-body">{children}</p>
}

export function BarList({ items }: { items: { label: string; value: number; note?: string; href?: string }[] }) {
  const max = Math.max(1, ...items.map(({ value }) => value))
  return (
    <ul className="px-5 pb-5 flex flex-col gap-3">
      {items.map(({ label, value, note, href }) => (
        <li key={label}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            {href ? (
              <Link href={href} className="text-ink truncate underline underline-offset-4 decoration-hairline-strong hover:decoration-ink">
                {label}
              </Link>
            ) : (
              <span className="text-ink truncate">{label}</span>
            )}
            <span className="text-ink font-semibold tabular-nums whitespace-nowrap">
              {value}
              {note && <span className="ml-2 font-normal text-body">{note}</span>}
            </span>
          </div>
          <div className="mt-1.5 h-2 rounded-r bg-canvas-softer" aria-hidden>
            {value > 0 && <div className="h-2 rounded-r bg-ink" style={{ width: `${(value / max) * 100}%` }} />}
          </div>
        </li>
      ))}
    </ul>
  )
}

export type Column<Row> = { label: string; value: (row: Row) => string | number; strong?: boolean }

export function MonthTable<Row extends { month: string }>({
  rows,
  columns,
  monthLabel,
}: {
  rows: Row[]
  columns: Column<Row>[]
  monthLabel: (month: string) => string
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm tabular-nums">
        <thead>
          <tr className="border-b border-hairline text-right text-xs text-body">
            <th scope="col" className="sticky left-0 bg-white px-5 py-2 text-left font-medium">
              Mes
            </th>
            {columns.map(({ label }) => (
              <th key={label} scope="col" className="px-3 last:pr-5 py-2 font-medium whitespace-nowrap">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-hairline">
          {rows.map((row, index) => (
            <tr key={row.month} className={cn("text-right", index === 0 && "font-semibold")}>
              <th scope="row" className="sticky left-0 bg-white px-5 py-3 text-left font-semibold text-ink whitespace-nowrap">
                {monthLabel(row.month)}
              </th>
              {columns.map(({ label, value, strong }) => (
                <td key={label} className={cn("px-3 last:pr-5 py-3 whitespace-nowrap text-ink", strong && "font-semibold")}>
                  {value(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
