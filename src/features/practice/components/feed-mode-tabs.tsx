import { cn } from '@/lib/utils'
import type { FeedMode } from '../history-feed'

const MODES: { value: FeedMode; label: string }[] = [
  { value: 'all', label: 'Tất cả' },
  { value: 'test', label: 'Thi thử' },
  { value: 'study', label: 'Luyện tập' },
]

export function FeedModeTabs({ value, onChange }: { value: FeedMode; onChange: (mode: FeedMode) => void }) {
  return (
    <div
      role="group"
      aria-label="Lọc lịch sử"
      className="border-border -mx-6 flex gap-2 overflow-x-auto border-b px-6 pb-3 [scrollbar-width:none] sm:mx-0 sm:px-0"
    >
      {MODES.map((m) => (
        <button
          key={m.value}
          type="button"
          aria-pressed={value === m.value}
          onClick={() => onChange(m.value)}
          className={cn(
            'min-h-10 shrink-0 rounded-xl border-[1.5px] px-5 py-2 text-sm font-semibold whitespace-nowrap transition-colors pointer-coarse:min-h-11',
            value === m.value
              ? 'border-primary-soft-border bg-primary-soft text-primary-soft-foreground shadow-sm'
              : 'border-border bg-card text-muted-foreground hover:bg-accent',
          )}
        >
          {m.label}
        </button>
      ))}
    </div>
  )
}
