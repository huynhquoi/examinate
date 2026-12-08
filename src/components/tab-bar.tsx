import { cn } from '@/lib/utils'

export function TabBar({
  tabs,
  active,
  onChange,
  label,
}: {
  tabs: string[]
  active: number
  onChange: (index: number) => void
  label?: string
}) {
  return (
    <div role="tablist" aria-label={label} className="flex gap-1 border-b border-border">
      {tabs.map((label, i) => (
        <button
          key={label}
          type="button"
          role="tab"
          aria-selected={i === active}
          onClick={() => onChange(i)}
          className={cn(
            'flex items-center gap-1.5 rounded-t-lg border border-b-0 border-transparent px-3 py-1.5 text-sm font-medium transition-colors pointer-coarse:min-h-11',
            i === active
              ? 'border-primary-soft-border bg-primary-soft text-primary-soft-foreground'
              : 'border-border bg-card text-muted-foreground hover:bg-accent',
          )}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
