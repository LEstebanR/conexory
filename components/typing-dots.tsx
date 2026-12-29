import { cn } from "@/lib/utils"

export default function TypingDots({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("flex w-fit animate-typing gap-1 rounded-2xl bg-canvas-soft px-3 py-2.5", className)}>
      <span className="h-1.5 w-1.5 rounded-full bg-body" />
      <span className="h-1.5 w-1.5 rounded-full bg-body" />
      <span className="h-1.5 w-1.5 rounded-full bg-body" />
    </span>
  )
}
