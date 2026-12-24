import { BookOpen } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { VocabStats } from '../vocab-types'
import { VocabStatTiles } from './vocab-stat-tiles'

export type VocabTab = { label: string; path: string }

type Props = {
  tabs: VocabTab[]
  active: number
  onChange: (path: string) => void
  stats: VocabStats | null
  showTiles: boolean
}

export function VocabSectionHeader({ tabs, active, onChange, stats, showTiles }: Props) {
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <span
            aria-hidden
            className="bg-primary-soft text-primary-soft-foreground grid size-11 shrink-0 place-items-center rounded-xl sm:size-14"
          >
            <BookOpen className="size-6 sm:size-7" />
          </span>
          <div className="min-w-0">
            <h1 className="text-xl leading-tight font-extrabold sm:text-2xl">Sổ từ vựng</h1>
            <p className="text-muted-foreground text-sm">
              Lưu, ôn tập và ghi nhớ từ vựng lâu hơn với Flashcard (FSRS-6).
            </p>
          </div>
        </div>
        {showTiles && <VocabStatTiles stats={stats} />}
      </div>

      <div
        role="tablist"
        aria-label="Khu sổ từ vựng"
        className="-mx-6 flex gap-2 overflow-x-auto px-6 [scrollbar-width:none] sm:mx-0 sm:px-0"
      >
        {tabs.map((tab, i) => (
          <button
            key={tab.path}
            type="button"
            role="tab"
            aria-selected={i === active}
            onClick={() => onChange(tab.path)}
            className={cn(
              'min-h-10 shrink-0 rounded-xl border-[1.5px] px-4 py-2 sm:px-5 text-sm font-semibold whitespace-nowrap transition-colors pointer-coarse:min-h-11',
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
