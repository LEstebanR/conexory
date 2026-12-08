"use client"

import { useState } from "react"
import Link from "next/link"
import Image from "next/image"
import { Button } from "@/components/ui/button"
import TrackedLink from "@/components/tracked-link"
import { Menu, X } from "lucide-react"
import { FLYER_TOOL_PATH } from "@/lib/urls"
import { cn } from "@/lib/utils"

const navLinks = [
  { label: "Funciones", href: "/#features" },
  { label: "Precios", href: "/#pricing" },
  // Between md and lg the desktop row has no room for a third link; the hero CTA covers it there.
  { label: "Generador de flyers", href: FLYER_TOOL_PATH, desktopFromLg: true, cta: "flyer_tool" as const },
]

export default function Navbar() {
  const [isOpen, setIsOpen] = useState(false)

  return (
    <>
    <nav className="fixed top-0 left-0 right-0 z-50 bg-white/80 backdrop-blur-md border-b border-hairline">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-ink flex items-center justify-center">
              <Image
                src="/mark-white.png"
                alt="Conexory"
                width={20}
                height={20}
                className="w-5 h-5"
              />
            </div>
            <span className="text-lg font-bold text-ink">
              Conexory
            </span>
          </Link>

          <div className="hidden md:flex items-center gap-1">
            {navLinks.map((link) => {
              const className = cn(
                "whitespace-nowrap text-sm font-medium text-body hover:text-ink hover:bg-canvas-soft rounded-full px-4 py-2 transition-colors",
                link.desktopFromLg && "hidden lg:inline-block"
              )
              return link.cta ? (
                <TrackedLink key={link.label} href={link.href} cta={link.cta} location="navbar" className={className}>
                  {link.label}
                </TrackedLink>
              ) : (
                <a key={link.label} href={link.href} className={className}>
                  {link.label}
                </a>
              )
            })}
          </div>

          <div className="hidden md:flex items-center gap-2">
            <Button variant="ghost" size="sm" asChild>
              <Link href="/login">Iniciar sesión</Link>
            </Button>
            <Button size="sm" asChild>
              <TrackedLink href="/register" cta="register" location="navbar">
                Crear cuenta gratis
              </TrackedLink>
            </Button>
          </div>

          <button
            className="md:hidden p-2 rounded-full text-ink hover:bg-canvas-soft transition-colors"
            onClick={() => setIsOpen(!isOpen)}
            aria-label="Abrir menú"
          >
            {isOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

      </div>
    </nav>

    {isOpen && (
      <div className="md:hidden fixed inset-x-0 top-16 bottom-0 z-40 bg-white overflow-y-auto">
        <div className="px-4 py-4 space-y-1">
          {navLinks.map((link) => {
            const className =
              "block px-3 py-3 text-base font-medium text-ink hover:bg-canvas-soft rounded-full transition-colors"
            return link.cta ? (
              <TrackedLink
                key={link.label}
                href={link.href}
                cta={link.cta}
                location="navbar_mobile"
                className={className}
                onClick={() => setIsOpen(false)}
              >
                {link.label}
              </TrackedLink>
            ) : (
              <a key={link.label} href={link.href} className={className} onClick={() => setIsOpen(false)}>
                {link.label}
              </a>
            )
          })}
          <div className="pt-3 flex flex-col gap-2">
            <Button variant="secondary" size="sm" className="w-full" asChild>
              <Link href="/login" onClick={() => setIsOpen(false)}>
                Iniciar sesión
              </Link>
            </Button>
            <Button size="sm" className="w-full" asChild>
              <TrackedLink
                href="/register"
                cta="register"
                location="navbar_mobile"
                onClick={() => setIsOpen(false)}
              >
                Crear cuenta gratis
              </TrackedLink>
            </Button>
          </div>
        </div>
      </div>
    )}
    </>
  )
}
