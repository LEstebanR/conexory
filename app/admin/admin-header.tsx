"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"

const TABS = [
  { href: "/admin", label: "Resumen" },
  { href: "/admin/dinero", label: "Dinero" },
  { href: "/admin/crecimiento", label: "Crecimiento" },
  { href: "/admin/usuarios", label: "Agentes" },
  { href: "/admin/errores", label: "Errores" },
  { href: "/admin/feedback", label: "Feedback" },
]
const PAGES = [...TABS, { href: "/admin/referidos", label: "Referidos" }]

// Lives in the layout, so changing tabs keeps the strip mounted and its
// horizontal scroll where the user left it.
export default function AdminHeader() {
  const pathname = usePathname()
  const title = PAGES.find(({ href }) => href === pathname)?.label ?? "Admin"

  return (
    <>
      <div className="mb-8">
        <p className="text-sm font-medium text-body mb-1">Admin</p>
        <h1 className="text-3xl sm:text-4xl font-bold text-ink">{title}</h1>
      </div>
      <nav
        aria-label="Secciones de admin"
        className="flex items-center gap-1 mb-8 border-b border-hairline overflow-x-auto overflow-y-hidden"
      >
        {TABS.map(({ href, label }) => {
          const isActive = pathname === href
          return (
            <Link
              key={href}
              href={href}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "px-3 sm:px-4 py-2.5 text-sm font-semibold whitespace-nowrap border-b-2 transition-colors",
                isActive ? "border-ink text-ink" : "border-transparent text-body hover:text-ink",
              )}
            >
              {label}
            </Link>
          )
        })}
      </nav>
    </>
  )
}
