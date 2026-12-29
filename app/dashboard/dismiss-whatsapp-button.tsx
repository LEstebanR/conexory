import { Button } from "@/components/ui/button"
import { dismissWhatsappStep } from "./actions"

// A plain form so it works before hydration and from Server Components.
export default function DismissWhatsappButton({ className }: { className?: string }) {
  return (
    <form action={dismissWhatsappStep} className={className}>
      <Button type="submit" variant="ghost" size="sm">
        No uso WhatsApp
      </Button>
    </form>
  )
}
