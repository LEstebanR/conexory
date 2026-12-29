import type { Metadata } from "next"
import Link from "next/link"
import type { Prisma } from "@prisma/client"
import { ExternalLink } from "lucide-react"
import { WhatsAppIcon } from "@/components/ui/whatsapp-icon"
import { countSegments, parseSegment, SEGMENTS, segmentWhere, type Segment } from "@/lib/admin/agents"
import { formatColombiaDate } from "@/lib/dates"
import { hasWhatsappContact, toWhatsAppNumber } from "@/lib/phone"
import { cn } from "@/lib/utils"
import { prisma } from "@/lib/prisma"
import { requireAdmin } from "@/lib/require-admin"
import { hasProAccess } from "@/lib/plans"
import { parseSignupSource, SIGNUP_SOURCE_LABELS } from "@/lib/attribution"
import AdminNav from "../admin-nav"
import PremiumToggle from "./premium-toggle"

export const metadata: Metadata = {
  title: "Agentes — Admin",
}

const PAGE_SIZE = 20

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string; estado?: string }>
}) {
  await requireAdmin()
  const sp = await searchParams
  const page = Math.max(1, Number(sp.page) || 1)
  const q = sp.q?.trim() ?? ""

  const segment = parseSegment(sp.estado)

  const search: Prisma.UserWhereInput = q
    ? {
        OR: [
          { email: { contains: q, mode: "insensitive" as const } },
          { name: { contains: q, mode: "insensitive" as const } },
        ],
      }
    : {}
  const where = segment ? { AND: [await segmentWhere(segment), search] } : search

  const [users, total, segmentCounts] = await Promise.all([
    prisma.user.findMany({
      where,
      select: {
        id: true,
        name: true,
        email: true,
        isPremium: true,
        premiumUntil: true,
        role: true,
        phone: true,
        phoneIsWhatsapp: true,
        createdAt: true,
        lastSeenAt: true,
        agentSlug: true,
        profilePublished: true,
        signupSource: true,
        subscription: { select: { currentPeriodEnd: true, status: true } },
        _count: { select: { properties: { where: { published: true } } } },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.user.count({ where }),
    countSegments(),
  ])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  function pageHref(p: number) {
    const params = new URLSearchParams()
    if (q) params.set("q", q)
    if (segment) params.set("estado", segment)
    params.set("page", String(p))
    return `/admin/usuarios?${params.toString()}`
  }

  return (
    <div className="flex-1 p-6 lg:p-10 max-w-5xl w-full mx-auto">
      <div className="mb-8">
        <p className="text-sm font-medium text-body mb-1">Admin</p>
        <h1 className="text-3xl sm:text-4xl font-bold text-ink">Agentes</h1>
      </div>

      <AdminNav />

      <div className="flex gap-2 mb-4 overflow-x-auto pb-1">
        <SegmentChip label="Todos" active={!segment} href="/admin/usuarios" />
        {(Object.keys(SEGMENTS) as Segment[]).map((key) => (
          <SegmentChip
            key={key}
            label={SEGMENTS[key]}
            count={segmentCounts[key]}
            active={segment === key}
            href={`/admin/usuarios?estado=${key}`}
          />
        ))}
      </div>

      <form method="get" className="mb-4">
        {segment && <input type="hidden" name="estado" value={segment} />}
        <input
          type="text"
          name="q"
          defaultValue={q}
          placeholder="Buscar por nombre o email…"
          className="w-full max-w-sm h-10 px-4 rounded-full border border-hairline-strong text-sm focus:outline-none focus:ring-2 focus:ring-ink"
        />
      </form>

      <div className="relative bg-white rounded-2xl border border-hairline overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-hairline text-left text-xs font-bold text-body uppercase tracking-wider">
              <th className="px-4 py-3">Agente</th>
              <th className="px-4 py-3">Origen</th>
              <th className="px-4 py-3">Activas</th>
              <th className="px-4 py-3">Registro</th>
              <th className="px-4 py-3 whitespace-nowrap">Último uso</th>
              <th className="px-4 py-3"><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {users.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-8 text-center text-body">
                  Sin resultados.
                </td>
              </tr>
            ) : (
              users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5 font-semibold text-ink whitespace-nowrap">
                      {u.name}
                      {u.profilePublished && u.agentSlug && (
                        <Link
                          href={`/agente/${u.agentSlug}`}
                          target="_blank"
                          aria-label={`Ver perfil de ${u.name}`}
                          className="text-body hover:text-ink transition-colors"
                        >
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      )}
                      <span
                        className={
                          hasProAccess(u)
                            ? "text-xs font-bold uppercase tracking-wider bg-ink text-white px-2 py-0.5 rounded-full"
                            : "text-xs font-bold uppercase tracking-wider bg-canvas-soft text-body px-2 py-0.5 rounded-full"
                        }
                      >
                        {hasProAccess(u) ? "Pro" : "Free"}
                      </span>
                    </div>
                    <p className="max-w-60 truncate text-xs text-body" title={u.email}>{u.email}</p>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <SignupSourceBadge value={u.signupSource} />
                  </td>
                  <td className="px-4 py-3 tabular-nums text-body">{u._count.properties}</td>
                  <td className="px-4 py-3 text-body whitespace-nowrap">{shortDate(u.createdAt)}</td>
                  <td className="px-4 py-3 text-body whitespace-nowrap">{u.lastSeenAt ? shortDate(u.lastSeenAt) : "—"}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="flex items-center justify-end gap-2">
                      {hasWhatsappContact(u) && (
                        <a
                          href={`https://wa.me/${toWhatsAppNumber(u.phone!)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Escribir a ${u.name} por WhatsApp`}
                          className="inline-flex w-8 h-8 items-center justify-center rounded-full border border-hairline-strong text-ink hover:bg-canvas-soft transition-colors"
                        >
                          <WhatsAppIcon className="w-4 h-4" />
                        </a>
                      )}
                      <PremiumToggle
                        userId={u.id}
                        userName={u.name}
                        initialIsPremium={u.isPremium}
                        initialPremiumUntil={u.premiumUntil?.toISOString() ?? null}
                        subscription={
                          u.subscription
                            ? {
                                currentPeriodEnd: u.subscription.currentPeriodEnd?.toISOString() ?? null,
                                status: u.subscription.status,
                              }
                            : null
                        }
                      />
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 mt-6">
          {page > 1 && (
            <Link
              href={pageHref(page - 1)}
              className="text-sm font-medium text-body hover:text-ink px-3 py-1.5 rounded-full border border-hairline-strong"
            >
              Anterior
            </Link>
          )}
          <span className="text-sm text-body px-2">
            Página {page} de {totalPages}
          </span>
          {page < totalPages && (
            <Link
              href={pageHref(page + 1)}
              className="text-sm font-medium text-body hover:text-ink px-3 py-1.5 rounded-full border border-hairline-strong"
            >
              Siguiente
            </Link>
          )}
        </div>
      )}
    </div>
  )
}

function shortDate(date: Date): string {
  return formatColombiaDate(date, { day: "2-digit", month: "2-digit", year: "2-digit" })
}

function SegmentChip({ label, count, active, href }: { label: string; count?: number; active: boolean; href: string }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "inline-flex items-center gap-1.5 h-9 px-4 rounded-full border text-sm font-medium whitespace-nowrap transition-colors",
        active ? "bg-ink border-ink text-white" : "bg-white border-hairline-strong text-body hover:text-ink",
      )}
    >
      {label}
      {count !== undefined && <span className="tabular-nums font-bold">{count}</span>}
    </Link>
  )
}

function SignupSourceBadge({ value }: { value: string | null }) {
  if (!value) return <span className="text-body">—</span>
  const source = parseSignupSource(value)
  return (
    <span className="text-xs font-bold uppercase tracking-wider bg-canvas-soft text-body px-2 py-0.5 rounded-full">
      {source ? SIGNUP_SOURCE_LABELS[source] : value}
    </span>
  )
}
