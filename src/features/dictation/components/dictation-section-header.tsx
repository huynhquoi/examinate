import { Headphones } from 'lucide-react'
import { cn } from '@/lib/utils'

type Tab = { label: string; path: string }

type Props = {
  tabs: Tab[]
  active: number
  onChange: (path: string) => void
}

export function DictationSectionHeader({ tabs, active, onChange }: Props) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 sm:gap-4">
        <span
          aria-hidden
          className="bg-primary-soft text-primary-soft-foreground grid size-11 shrink-0 place-items-center rounded-xl sm:size-14"
        >
          <Headphones className="size-6 sm:size-7" />
        </span>
        <div className="min-w-0">
          <h1 className="text-xl leading-tight font-extrabold sm:text-2xl">Luyện nghe điền từ</h1>
          <p className="text-muted-foreground text-sm">
            Luyện nghe và điền từ còn thiếu để nâng cao kỹ năng nghe chi tiết.
          </p>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Khu luyện nghe"
        className="border-border -mx-6 flex gap-2 overflow-x-auto border-b px-6 pb-3 [scrollbar-width:none] sm:mx-0 sm:px-0"
      >
        {tabs.map((tab, i) => (
          <button
            key={tab.path}
            type="button"
            role="tab"
            aria-selected={i === active}
            onClick={() => onChange(tab.path)}
            className={cn(
              'min-h-10 shrink-0 rounded-xl border-[1.5px] px-5 py-2 text-sm font-semibold whitespace-nowrap transition-colors pointer-coarse:min-h-11',
              i === active
                ? 'border-primary-soft-border bg-primary-soft text-primary-soft-foreground shadow-sm'
                : 'border-border bg-card text-muted-foreground hover:bg-accent',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>
    </div>
  )
}
