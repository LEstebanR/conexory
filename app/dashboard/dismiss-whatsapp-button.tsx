import { dismissWhatsappStep } from "./actions"
import { cn } from "@/lib/utils"

// A plain form so it works before hydration and from Server Components.
export default function DismissWhatsappButton({ className }: { className?: string }) {
  return (
    <form action={dismissWhatsappStep} className={className}>
      <button
        type="submit"
        className={cn(
          "rounded-full px-3 py-1 text-xs font-medium text-body underline underline-offset-2",
          "hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/20",
        )}
      >
        No uso WhatsApp
      </button>
    </form>
  )
}
