import { useState } from 'react'
import { Check } from 'lucide-react'
import { ProgressRing } from '@/components/progress-ring'
import { cn } from '@/lib/utils'
import { formatStudyTime, periodFraction, periodRows } from '../home-goals'
import { CARD, GOAL_ICONS, ICON_TILE } from '../home-goal-visuals'
import type { HomeProgress, PeriodKey } from '../student-home-api'

const PERIODS: ReadonlyArray<{ key: PeriodKey; label: string }> = [
  { key: 'today', label: 'Hôm nay' },
  { key: 'd7', label: '7 ngày' },
  { key: 'd30', label: '30 ngày' },
  { key: 'all', label: 'Tất cả' },
]

export function HomeProgressUnavailable() {
  return (
    <section aria-labelledby="home-progress" className={cn(CARD, 'space-y-2 xl:col-span-2')}>
      <h2 id="home-progress" className="text-lg font-bold">
        Tiến độ học tập
      </h2>
      <p className="text-muted-foreground text-sm">Chưa tải được tiến độ. Bạn vẫn luyện bình thường nhé.</p>
    </section>
  )
}

export function HomeProgressCard({ progress }: { progress: HomeProgress }) {
  const [period, setPeriod] = useState<PeriodKey>('today')
  const stats = progress.periods[period]
  const rows = periodRows(stats, period)
  const fraction = periodFraction(rows)
  const time = formatStudyTime(stats.seconds)

  return (
    <section aria-labelledby="home-progress" className={cn(CARD, 'min-w-0 space-y-5')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="home-progress" className="text-xl font-bold">
          Tiến độ học tập
        </h2>
        <div role="tablist" aria-label="Kỳ thống kê" className="bg-muted flex w-full overflow-x-auto rounded-xl p-1 sm:w-auto">
          {PERIODS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={period === key}
              onClick={() => setPeriod(key)}
              className={cn(
                'flex-1 rounded-lg px-1.5 py-1 text-[13px] font-medium whitespace-nowrap sm:px-3 sm:text-sm transition-colors pointer-coarse:min-h-11',
                period === key ? 'bg-card text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-col items-center gap-5 sm:flex-row">
        <ProgressRing
          fraction={fraction ?? 1}
          label={`Thời gian học: ${time}`}
          size={136}
          stroke={13}
          trackClassName="stroke-primary-soft"
          arcClassName={fraction === null ? 'stroke-primary-soft-border' : 'stroke-primary'}
        >
          <span className="flex flex-col items-center px-3 text-center leading-tight">
            <span className="text-xl font-bold">{time}</span>
            <span className="text-muted-foreground text-xs font-normal">Thời gian học</span>
          </span>
        </ProgressRing>
        <ul className="w-full min-w-0 flex-1 space-y-3">
          {rows.map((r) => {
            const Icon = GOAL_ICONS[r.key]
            return (
              <li key={r.key} className="flex items-center gap-3">
                <span className={ICON_TILE}>
                  <Icon className="size-4" aria-hidden />
                </span>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-semibold">{r.label}</span>
                    <span className="text-muted-foreground tabular-nums">
                      {r.periodTarget === null ? r.value : `${r.value} / ${r.periodTarget}`} {r.unit}
                    </span>
                  </div>
                  <div aria-hidden className="bg-muted h-2 overflow-hidden rounded-full">
                    <div className="bg-primary-ink h-full rounded-full" style={{ width: `${Math.round(r.fraction * 100)}%` }} />
                  </div>
                </div>
                <span
                  className={cn(
                    'flex size-5 shrink-0 items-center justify-center rounded-full',
                    r.done ? 'bg-emerald-500 text-white' : 'invisible',
                  )}
                >
                  <Check className="size-3.5" aria-label="Đạt mục tiêu" />
                </span>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
