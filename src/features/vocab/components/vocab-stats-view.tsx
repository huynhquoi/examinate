import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { VocabStatsState } from '../use-vocab-stats'
import { STATUS_LABEL } from '../vocab-format'
import type { VocabStats, VocabStatus } from '../vocab-types'

const BAR_AREA_PX = 140
const STATUSES: VocabStatus[] = ['due', 'learning', 'remembered']
const BAR_TONE: Record<VocabStatus, string> = { due: 'bg-orange-500', learning: 'bg-sky-500', remembered: 'bg-green-500' }

// "2026-12-24" -> "24/12": the server already bucketed days in Asia/Saigon.
const dayLabel = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`

function ReviewsChart({ stats }: { stats: VocabStats }) {
  const max = Math.max(1, ...stats.reviewsPerDay.map((d) => d.count))
  const total = stats.reviewsPerDay.reduce((n, d) => n + d.count, 0)
  return (
    <section aria-labelledby="vocab-stats-reviews" className="border-border bg-card space-y-4 rounded-2xl border p-4 shadow-sm sm:p-5">
      <div>
        <h2 id="vocab-stats-reviews" className="text-base font-bold sm:text-lg">
          Lượt ôn mỗi ngày
        </h2>
        <p className="text-muted-foreground text-sm">14 ngày gần nhất · tổng {total} lượt</p>
      </div>
      <ol className="flex items-end gap-1 sm:gap-2" style={{ height: BAR_AREA_PX + 40 }}>
        {stats.reviewsPerDay.map((d, i) => (
          <li key={d.day} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${dayLabel(d.day)}: ${d.count} lượt`}>
            <span className="text-xs font-semibold tabular-nums">{d.count > 0 ? d.count : ''}</span>
            <span
              role="img"
              aria-label={`${dayLabel(d.day)}: ${d.count} lượt ôn`}
              className={cn('w-full max-w-8 rounded-t-md', d.count > 0 ? 'bg-primary' : 'bg-muted')}
              style={{ height: d.count > 0 ? Math.max(6, Math.round((d.count / max) * BAR_AREA_PX)) : 3 }}
            />
            <span className={cn('text-muted-foreground text-[10px] tabular-nums sm:text-xs', i % 2 === 1 && 'max-sm:invisible')}>
              {dayLabel(d.day)}
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}

function StatusDistribution({ stats }: { stats: VocabStats }) {
  return (
    <section aria-labelledby="vocab-stats-status" className="border-border bg-card space-y-4 rounded-2xl border p-4 shadow-sm sm:p-5">
      <div>
        <h2 id="vocab-stats-status" className="text-base font-bold sm:text-lg">
          Phân bố trạng thái
        </h2>
        <p className="text-muted-foreground text-sm">{stats.total} từ trong sổ</p>
      </div>
      {stats.total === 0 ? (
        <p className="text-muted-foreground text-sm">Chưa có từ nào trong sổ.</p>
      ) : (
        <>
          <div role="img" aria-label="Tỉ lệ trạng thái" className="bg-muted flex h-4 overflow-hidden rounded-full">
            {STATUSES.map((s) => (
              <span key={s} className={BAR_TONE[s]} style={{ width: `${(stats[s] / stats.total) * 100}%` }} />
            ))}
          </div>
          <ul className="space-y-2">
            {STATUSES.map((s) => (
              <li key={s} className="flex items-center gap-2 text-sm">
                <span aria-hidden className={cn('size-3 rounded-full', BAR_TONE[s])} />
                <span className="flex-1">{STATUS_LABEL[s]}</span>
                <span className="font-bold tabular-nums">{stats[s]}</span>
                <span className="text-muted-foreground w-12 text-right tabular-nums">{Math.round((stats[s] / stats.total) * 100)}%</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

export function VocabStatsView({ state }: { state: VocabStatsState }) {
  if (state.status === 'loading') {
    return (
      <div className="flex justify-center p-8">
        <Loader2 className="text-muted-foreground size-6 animate-spin" />
      </div>
    )
  }
  if (state.status === 'error') {
    return <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">{state.message}</p>
  }
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <ReviewsChart stats={state.stats} />
      <StatusDistribution stats={state.stats} />
    </div>
  )
}
