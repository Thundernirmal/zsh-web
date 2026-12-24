import type { ComponentProps } from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-[color,background-color,border-color,box-shadow,transform] select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        // The ring has the color of this button, so a space separates the two.
        default: "bg-primary text-primary-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-background hover:bg-[color-mix(in_oklab,var(--primary),var(--foreground)_18%)]",
        outline:
          "border-border bg-background hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)] aria-expanded:bg-secondary aria-expanded:text-secondary-foreground",
        ghost:
          "hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground",
        destructive:
          "bg-destructive/10 text-destructive hover:bg-destructive/20",
        link: "text-primary underline-offset-4 hover:underline",
      },
      // A compact size applies only with a fine pointer. A touch device gets 44px at all widths.
      size: {
        default:
          "h-8 min-h-11 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 sm:pointer-fine:min-h-0",
        xs: "h-6 min-h-11 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 sm:pointer-fine:min-h-0 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 min-h-11 gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 text-[0.8rem] in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 sm:pointer-fine:min-h-0 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-11 gap-2 px-5 text-base font-semibold",
        icon: "size-8 min-h-11 min-w-11 sm:pointer-fine:min-h-0 sm:pointer-fine:min-w-0",
        "icon-xs":
          "size-6 min-h-11 min-w-11 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-lg sm:pointer-fine:min-h-0 sm:pointer-fine:min-w-0 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "size-7 min-h-11 min-w-11 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg sm:pointer-fine:min-h-0 sm:pointer-fine:min-w-0",
        "icon-lg": "size-9 min-h-11 min-w-11 sm:pointer-fine:min-h-0 sm:pointer-fine:min-w-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ComponentProps<"button"> & VariantProps<typeof buttonVariants>) {
  // A native button is sufficient. The Button of Base UI adds 4 KB to each command page.
  return (
    <button
      type="button"
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
