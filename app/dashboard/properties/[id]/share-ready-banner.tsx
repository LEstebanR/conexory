"use client"

import { useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { X } from "lucide-react"
import { WhatsAppIcon } from "@/components/ui/whatsapp-icon"
import { SHARE_INFO_IDS } from "@/lib/share-message-options"
import { buildBody, stripEmojis, type TemplateCtx } from "./share-panel"
import { incrementShares } from "./actions"
import ReferralPrompt from "../../referral-prompt"

export default function ShareReadyBanner({
  propertyId,
  url,
  property,
  referralUrl,
}: {
  propertyId: string
  url: string
  property: Omit<TemplateCtx, "include">
  referralUrl?: string
}) {
  const router = useRouter()
  const pathname = usePathname()
  const [shared, setShared] = useState(false)

  const body = buildBody("intro", { ...property, include: [...SHARE_INFO_IDS] })
  const waUrl = (text: string) => `https://wa.me/?text=${encodeURIComponent(text + "\n" + url)}`

  function dismiss() {
    router.replace(pathname, { scroll: false })
  }

  function handleShare(e: React.MouseEvent<HTMLAnchorElement>) {
    // Mirrors SharePanel: desktop WhatsApp renders emoji poorly. Decided at click
    // time (not render) so the server-rendered href stays hydration-safe.
    if (window.matchMedia("(pointer: fine)").matches) e.currentTarget.href = waUrl(stripEmojis(body))
    incrementShares(propertyId).catch(() => {})
    if (referralUrl) {
      // Drop ?nueva=1 without re-rendering the page, so a reload after coming
      // back from WhatsApp doesn't offer (and count) the same share again.
      window.history.replaceState(null, "", pathname)
      setShared(true)
    } else dismiss()
  }

  if (shared && referralUrl) {
    return <ReferralPrompt url={referralUrl} location="share_banner" onClose={dismiss} className="mb-4" />
  }

  return (
    <div className="relative bg-canvas-soft rounded-2xl p-6 mb-4">
      <button
        type="button"
        onClick={dismiss}
        aria-label="Cerrar"
        className="absolute top-3 right-3 p-1.5 rounded-full text-body hover:bg-surface-pressed hover:text-ink transition-colors"
      >
        <X className="w-4 h-4" />
      </button>
      <p className="text-lg font-bold text-ink pr-8">
        ¡Tu ficha está lista! Compártela por WhatsApp
      </p>
      <p className="text-sm text-body mt-1 mb-5">
        Se abre WhatsApp con un mensaje listo, con los datos de la propiedad y tu link. Puedes editarlo antes de enviarlo.
      </p>
      <a
        href={waUrl(body)}
        target="_blank"
        rel="noopener noreferrer"
        onClick={handleShare}
        className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-ink px-6 h-12 text-sm font-bold text-white hover:bg-elevated transition-colors"
      >
        <WhatsAppIcon className="w-5 h-5" />
        Compartir por WhatsApp
      </a>
    </div>
  )
}
