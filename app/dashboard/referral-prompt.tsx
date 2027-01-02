"use client"

import { useEffect, useRef, useState } from "react"
import { Check, Copy, Users, X } from "lucide-react"
import { WhatsAppIcon } from "@/components/ui/whatsapp-icon"
import { cn } from "@/lib/utils"
import { confirmDismissal, referralWhatsappUrl, type ReferralPromptLocation } from "@/lib/referral"
import { dismissReferralPrompt, trackReferralPromptEvent } from "./actions"

export default function ReferralPrompt({
  url,
  location,
  onClose,
  className,
}: {
  url: string
  location: ReferralPromptLocation
  onClose?: () => void
  className?: string
}) {
  const [hidden, setHidden] = useState(false)
  const [copied, setCopied] = useState(false)
  const [closing, setClosing] = useState(false)
  const [closeFailed, setCloseFailed] = useState(false)
  const shownTracked = useRef(false)

  useEffect(() => {
    if (shownTracked.current) return
    shownTracked.current = true
    trackReferralPromptEvent("referral_prompt_shown", location).catch(() => {})
  }, [location])

  async function close() {
    setClosing(true)
    setCloseFailed(false)
    const dismissed = await confirmDismissal(dismissReferralPrompt)
    setClosing(false)
    if (!dismissed) {
      setCloseFailed(true)
      return
    }
    setHidden(true)
    onClose?.()
  }

  function handleWhatsapp() {
    trackReferralPromptEvent("referral_whatsapp_clicked", location).catch(() => {})
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      return
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
    trackReferralPromptEvent("referral_link_copied", location).catch(() => {})
  }

  if (hidden) return null

  return (
    <div className={cn("relative bg-white rounded-2xl border border-hairline p-6", className)}>
      <button
        type="button"
        onClick={close}
        disabled={closing}
        aria-label="Cerrar"
        className="absolute top-3 right-3 p-1.5 rounded-full text-body hover:bg-canvas-soft hover:text-ink transition-colors disabled:opacity-60"
      >
        <X className="w-4 h-4" />
      </button>
      <div className="flex items-center gap-2 mb-1 pr-8">
        <Users className="w-4 h-4 text-ink flex-shrink-0" strokeWidth={1.75} />
        <p className="text-lg font-bold text-ink">Invita a un colega</p>
      </div>
      <p className="text-sm text-body mb-5">
        ¿Conoces a otro agente? Envíale tu link. Cuando se registre con él y pase a Pro, recibes un mes de Pro gratis.
      </p>
      <div className="flex flex-col sm:flex-row gap-2">
        <a
          href={referralWhatsappUrl(url)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={handleWhatsapp}
          className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-ink px-6 h-11 text-sm font-bold text-white hover:bg-elevated transition-colors"
        >
          <WhatsAppIcon className="w-5 h-5" />
          Enviar por WhatsApp
        </a>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-full border border-hairline-strong bg-white px-6 h-11 text-sm font-medium text-ink hover:bg-canvas-soft transition-colors"
        >
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          {copied ? "Link copiado" : "Copiar link"}
        </button>
      </div>
      {closeFailed && (
        <p role="alert" className="text-sm text-danger-600 mt-3">
          No pudimos cerrar la tarjeta. Revisa tu conexión e inténtalo de nuevo.
        </p>
      )}
    </div>
  )
}
