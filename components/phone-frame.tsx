import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

export default function PhoneFrame({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn("rounded-[2.25rem] bg-elevated p-2 shadow-2xl shadow-black/60 ring-1 ring-white/15", className)}>
      <div className="h-full overflow-hidden rounded-[1.75rem] bg-white">{children}</div>
    </div>
  )
}
