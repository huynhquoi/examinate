import type { HomeStats } from '../student-home-api'

type Tile = { label: string; value: (s: HomeStats) => string; className: string }

const TILES: Tile[] = [
  { label: 'Đề đã làm', value: (s) => String(s.examsDone), className: 'bg-success-soft text-success-soft-foreground' },
  { label: 'Lượt luyện tập', value: (s) => String(s.attemptsDone), className: 'bg-primary-soft text-primary-soft-foreground' },
  {
    label: 'Điểm full test cao nhất',
    value: (s) => (s.bestFullScore === null ? '—' : String(s.bestFullScore)),
    className: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300',
  },
  {
    label: 'Đoạn nghe đã làm',
    value: (s) => String(s.dictationGroupsDone),
    className: 'bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300',
  },
]

export function HomeStatsCard({ stats }: { stats: HomeStats }) {
  return (
    <div className="border-border bg-card grid grid-cols-2 gap-3 rounded-xl border-[1.5px] p-3">
      {TILES.map((tile) => (
        <div
          key={tile.label}
          className={`flex flex-col items-center justify-center gap-1 rounded-lg px-2 py-4 text-center ${tile.className}`}
        >
          <span className="text-2xl font-bold tabular-nums">{tile.value(stats)}</span>
          <span className="text-xs leading-snug font-medium">{tile.label}</span>
        </div>
      ))}
    </div>
  )
}
