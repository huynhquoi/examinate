import type { HomeStats } from '../student-home-api'

type Tile = { label: string; value: (s: HomeStats) => string; className: string }

const TILES: Tile[] = [
  { label: 'Đề đã làm', value: (s) => String(s.examsDone), className: 'text-success-soft-foreground' },
  { label: 'Lượt luyện tập', value: (s) => String(s.attemptsDone), className: 'text-primary-soft-foreground' },
  {
    label: 'Điểm full test cao nhất',
    value: (s) => (s.bestFullScore === null ? '—' : String(s.bestFullScore)),
    className: 'text-sky-700 dark:text-sky-400',
  },
  {
    label: 'Đoạn nghe đã làm',
    value: (s) => String(s.dictationGroupsDone),
    className: 'text-violet-700 dark:text-violet-400',
  },
]

export function HomeStatsCard({ stats }: { stats: HomeStats }) {
  return (
    <div className="border-border bg-card grid grid-cols-2 gap-3 rounded-xl border-[1.5px] p-3">
      {TILES.map((tile) => (
        <div
          key={tile.label}
          className="bg-background flex flex-col items-center justify-center gap-1 rounded-lg px-2 py-4 text-center"
        >
          <span className={`text-2xl font-bold tabular-nums ${tile.className}`}>{tile.value(stats)}</span>
          <span className="text-muted-foreground text-xs leading-snug">{tile.label}</span>
        </div>
      ))}
    </div>
  )
}
