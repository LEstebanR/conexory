"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"

const TABS = [
  { href: "/admin", label: "Resumen", exact: true },
  { href: "/admin/dinero", label: "Dinero", exact: false },
  { href: "/admin/crecimiento", label: "Crecimiento", exact: false },
  { href: "/admin/usuarios", label: "Agentes", exact: false },
  { href: "/admin/errores", label: "Errores", exact: false },
  { href: "/admin/feedback", label: "Feedback", exact: false },
]

export default function AdminNav() {
  const pathname = usePathname()

  return (
    <div className="flex items-center gap-1 mb-8 border-b border-hairline overflow-x-auto overflow-y-hidden">
      {TABS.map((tab) => {
        const isActive = tab.exact ? pathname === tab.href : pathname.startsWith(tab.href)
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={cn(
              "px-3 sm:px-4 py-2.5 text-sm font-semibold whitespace-nowrap border-b-2 transition-colors",
              isActive
                ? "border-ink text-ink"
                : "border-transparent text-body hover:text-ink"
            )}
          >
            {tab.label}
          </Link>
        )
      })}
    </div>
  )
}
