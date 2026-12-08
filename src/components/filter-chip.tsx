import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export function FilterChip({ active, className, ...props }: ComponentProps<'button'> & { active: boolean }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      {...props}
      className={cn(
        'inline-flex items-center rounded-full border px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors pointer-coarse:min-h-11',
        active
          ? 'border-primary-soft-border bg-primary-soft text-primary-soft-foreground'
          : 'border-border bg-card text-muted-foreground hover:bg-accent',
        className,
      )}
    />
  )
}
