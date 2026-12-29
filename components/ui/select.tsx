import { cva, type VariantProps } from "class-variance-authority"
import { ChevronDown } from "lucide-react"
import { type ComponentType, type SelectHTMLAttributes, forwardRef } from "react"
import { cn } from "@/lib/utils"

const selectVariants = cva(
  "w-full cursor-pointer appearance-none border border-hairline-strong bg-white text-sm text-ink outline-none focus:ring-2 focus:border-ink disabled:cursor-not-allowed disabled:opacity-50 transition-all duration-200",
  {
    variants: {
      variant: {
        field: "h-11 rounded-lg pl-4 pr-10 focus:ring-ink",
        pill: "h-9 rounded-full pl-3.5 pr-8 font-semibold focus:ring-ink/30",
      },
    },
    defaultVariants: { variant: "field" },
  }
)

interface SelectProps
  extends SelectHTMLAttributes<HTMLSelectElement>,
    VariantProps<typeof selectVariants> {
  icon?: ComponentType<{ className?: string }>
}

// The browser's own arrow sticks to the border and ignores the padding, so it's
// hidden and drawn here. Every select in the app must use this component.
const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, variant, icon: Icon, ...props }, ref) => {
    return (
      <span className="relative block w-full">
        {Icon && (
          <Icon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mute" />
        )}
        <select className={cn(selectVariants({ variant }), Icon && "pl-9", className)} ref={ref} {...props} />
        <ChevronDown
          aria-hidden
          className={cn(
            "pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-body",
            variant === "pill" ? "right-2.5" : "right-3.5"
          )}
        />
      </span>
    )
  }
)
Select.displayName = "Select"

export { Select }
