import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"

import { cn } from "@/lib/utils"

/**
 * Bộ variant khớp `design-usage.md` (phase 01) — theo NGỮ CẢNH, không theo mức độ
 * nhấn mạnh chung chung của shadcn gốc: `listening` xanh (Part 1-4), `reading` hồng
 * (Part 5-7), `success` xanh lá (đúng/đã publish), `destructive` đỏ (sai/cảnh báo,
 * giữ nguyên semantic đỏ theo CLAUDE.md), `muted` xám trung tính (nháp/vô hiệu).
 */
const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full border px-2 py-0.5 text-sm font-medium whitespace-nowrap transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&>svg]:pointer-events-none [&>svg]:size-3",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        listening: "border-primary-soft-border bg-primary-soft text-primary-soft-foreground",
        reading:
          "border-accent-pink-soft-border bg-accent-pink-soft text-accent-pink-soft-foreground",
        success: "border-success-soft-border bg-success-soft text-success-soft-foreground",
        destructive:
          "border-transparent bg-destructive text-white focus-visible:ring-destructive/20 dark:bg-destructive/60 dark:focus-visible:ring-destructive/40",
        muted: "border-border bg-muted text-muted-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "span"

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
