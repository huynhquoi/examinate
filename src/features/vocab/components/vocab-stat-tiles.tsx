import { BookOpen, CheckCircle2, Layers, RefreshCw, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { VocabStats } from '../vocab-types'

const TILES: ReadonlyArray<{ key: keyof Pick<VocabStats, 'total' | 'due' | 'learning' | 'remembered'>; label: string; icon: LucideIcon; tone: string; num: string }> = [
  { key: 'total', label: 'Tổng số từ', icon: Layers, tone: 'bg-primary-soft text-primary-soft-foreground', num: 'text-foreground' },
  { key: 'due', label: 'Đến hạn ôn', icon: RefreshCw, tone: 'bg-primary-soft text-primary-soft-foreground', num: 'text-primary-soft-foreground' },
  { key: 'learning', label: 'Đang học', icon: BookOpen, tone: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300', num: 'text-foreground' },
  { key: 'remembered', label: 'Đã ghi nhớ', icon: CheckCircle2, tone: 'bg-success-soft text-success-soft-foreground', num: 'text-foreground' },
]

export function VocabStatTiles({ stats }: { stats: VocabStats | null }) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3 xl:flex xl:shrink-0">
      {TILES.map(({ key, label, icon: Icon, tone, num }) => (
        <li key={key} className="border-border bg-card flex min-w-0 items-center gap-3 rounded-2xl border p-3 shadow-sm xl:px-4 xl:py-3.5">
          <span aria-hidden className={cn('grid size-10 shrink-0 place-items-center rounded-full', tone)}>
            <Icon className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="text-muted-foreground text-xs font-medium sm:text-sm xl:whitespace-nowrap">{label}</p>
            <p className={cn('text-2xl leading-none font-extrabold tabular-nums', num)}>{stats === null ? '—' : stats[key]}</p>
          </div>
        </li>
      ))}
    </ul>
  )
}
