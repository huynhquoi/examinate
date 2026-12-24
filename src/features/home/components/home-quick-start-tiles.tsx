import { ArrowRight, BookOpen, Clock, Headphones, Layers, PenLine, Target, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { QuickTargets } from '../home-goals'

const TILE = 'flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl p-4 last:col-span-2 xl:last:col-span-1 text-center text-sm font-semibold transition-shadow hover:shadow-md'

const PASTEL_TILES: ReadonlyArray<{ key: keyof QuickTargets; label: string; icon: LucideIcon; tone: string }> = [
  { key: 'listening', label: 'Nghe Part 1–4', icon: Headphones, tone: 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300' },
  { key: 'reading', label: 'Đọc Part 5–7', icon: BookOpen, tone: 'bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300' },
  { key: 'dictation', label: 'Nghe điền từ', icon: PenLine, tone: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300' },
  { key: 'vocab', label: 'Sổ từ vựng', icon: Layers, tone: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
  { key: 'history', label: 'Lịch sử', icon: Clock, tone: 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300' },
]

export function HomeQuickStartTiles({ targets }: { targets: QuickTargets }) {
  return (
    <section aria-labelledby="home-quick-start" className="w-full space-y-3">
      <h2 id="home-quick-start" className="text-xl font-bold">
        Bắt đầu luyện tập
      </h2>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-[2fr_repeat(5,1fr)]">
        <Link
          to={targets.mock}
          className="bg-primary text-primary-foreground col-span-2 flex items-center gap-4 rounded-2xl p-4 shadow-sm transition-opacity hover:opacity-90 xl:col-span-1"
        >
          <Target className="size-10 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block text-lg font-bold">Thi thử</span>
            <span className="block text-xs opacity-90">Làm đề đầy đủ, bám sát format</span>
          </span>
          <ArrowRight className="size-5 shrink-0" aria-hidden />
        </Link>
        {PASTEL_TILES.map(({ key, label, icon: Icon, tone }) => (
          <Link key={key} to={targets[key]} className={`${TILE} ${tone}`}>
            <Icon className="size-7" aria-hidden />
            {label}
          </Link>
        ))}
      </div>
    </section>
  )
}
