"use client"

import { useEffect, useState, useSyncExternalStore } from "react"
import Link from "next/link"
import Image from "next/image"
import { Button } from "@/components/ui/button"
import TrackedLink from "@/components/tracked-link"
import { Menu, X } from "lucide-react"
import { FLYER_TOOL_PATH } from "@/lib/urls"
import { cn } from "@/lib/utils"

const MENU_ID = "navbar-menu"
const SCROLLED_AFTER_PX = 16

const linkClass =
  "whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium text-body transition-colors hover:bg-canvas-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-ink"
const mobileLinkClass =
  "block rounded-full px-4 py-3 text-base font-medium text-ink transition-colors hover:bg-canvas-soft focus-visible:outline-2 focus-visible:outline-ink"

function subscribeToScroll(onChange: () => void) {
  window.addEventListener("scroll", onChange, { passive: true })
  return () => window.removeEventListener("scroll", onChange)
}

function useScrolled() {
  return useSyncExternalStore(
    subscribeToScroll,
    () => window.scrollY > SCROLLED_AFTER_PX,
    () => false
  )
}

export default function Navbar() {
  const [isOpen, setIsOpen] = useState(false)
  const scrolled = useScrolled()
  const floating = scrolled || isOpen

  useEffect(() => {
    if (!isOpen) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsOpen(false)
    }
    window.addEventListener("keydown", closeOnEscape)
    return () => window.removeEventListener("keydown", closeOnEscape)
  }, [isOpen])

  const closeMenu = () => setIsOpen(false)

  return (
    <header
      className={cn(
        "pointer-events-none fixed inset-x-0 top-0 z-50 transition-[padding] duration-300 ease-out",
        floating ? "px-3 pt-3" : "px-0 pt-2"
      )}
    >
      <nav
        aria-label="Principal"
        className={cn(
          "pointer-events-auto mx-auto rounded-[1.75rem] border transition-[max-width,padding,background-color,border-color,box-shadow] duration-300 ease-out",
          floating
            ? "max-w-3xl border-hairline pr-2 pl-4 shadow-lg shadow-black/5"
            : "max-w-6xl border-transparent px-5 max-md:pr-2 sm:px-6 lg:px-8",
          isOpen ? "bg-white" : scrolled && "bg-white/90 backdrop-blur-md"
        )}
      >
        <div className="flex h-14 items-center justify-between gap-3">
          <Link href="/" aria-label="Conexory, inicio" className="flex items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-ink">
              <Image src="/mark-white.png" alt="" width={20} height={20} className="h-5 w-5" />
            </span>
            <span className="text-lg font-bold text-ink max-[359px]:hidden">Conexory</span>
          </Link>

          <div className="flex items-center gap-1">
            <div className="hidden items-center md:flex">
              <Link href="/precios" className={linkClass}>
                Precios
              </Link>
              <TrackedLink href={FLYER_TOOL_PATH} cta="flyer_tool" location="navbar" className={linkClass}>
                Flyers gratis
              </TrackedLink>
              <Link href="/login" className={linkClass}>
                Iniciar sesión
              </Link>
            </div>

            <Button size="sm" className="h-10 text-sm md:ml-2" asChild>
              <TrackedLink href="/register" cta="register" location="navbar">
                <span>
                  Crear cuenta<span className="hidden md:inline"> gratis</span>
                </span>
              </TrackedLink>
            </Button>

            <button
              type="button"
              className="flex h-11 w-11 items-center justify-center rounded-full text-ink transition-colors hover:bg-canvas-soft focus-visible:outline-2 focus-visible:outline-ink md:hidden"
              onClick={() => setIsOpen(!isOpen)}
              aria-label={isOpen ? "Cerrar menú" : "Abrir menú"}
              aria-expanded={isOpen}
              aria-controls={MENU_ID}
            >
              {isOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        <div id={MENU_ID} hidden={!isOpen} className="-ml-2 border-t border-hairline py-2 md:hidden">
          <Link href="/precios" className={mobileLinkClass} onClick={closeMenu}>
            Precios
          </Link>
          <TrackedLink
            href={FLYER_TOOL_PATH}
            cta="flyer_tool"
            location="navbar_mobile"
            className={mobileLinkClass}
            onClick={closeMenu}
          >
            Flyers gratis
          </TrackedLink>
          <Link href="/login" className={mobileLinkClass} onClick={closeMenu}>
            Iniciar sesión
          </Link>
        </div>
      </nav>
    </header>
  )
}
