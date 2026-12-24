import { Check, Target } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { GOAL_TARGET_KEY, goalRows, goalsDoneCount, type QuickTargets } from '../home-goals'
import { CARD, GOAL_ICONS, GOAL_TITLES, ICON_TILE } from '../home-goal-visuals'
import type { GoalsToday } from '../student-home-api'

export function HomeGoalsTodayCard({ goals, targets }: { goals: GoalsToday; targets: QuickTargets }) {
  const rows = goalRows(goals)

  return (
    <section aria-labelledby="home-goals-today" className={cn(CARD, 'min-w-0 space-y-3')}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h2 id="home-goals-today" className="flex items-center gap-2 text-lg font-bold whitespace-nowrap sm:text-xl">
          <Target className="text-primary size-5 shrink-0 sm:size-6" aria-hidden />
          Mục tiêu hôm nay
        </h2>
        <span className="bg-primary-soft text-primary-soft-foreground rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap sm:text-sm">
          Hoàn thành {goalsDoneCount(rows)} / {rows.length}
        </span>
      </div>
      <ul className="space-y-1">
        {rows.map((g) => {
          const Icon = GOAL_ICONS[g.key]
          return (
            <li key={g.key}>
              <Link
                to={targets[GOAL_TARGET_KEY[g.key]]}
                aria-label={`${g.label}: ${g.value} trên ${g.target} ${g.unit}`}
                className={cn(
                  'flex items-center gap-3 rounded-xl px-2 py-2.5 pointer-coarse:min-h-14 transition-colors',
                  g.done ? 'bg-emerald-50 dark:bg-emerald-950/40' : 'hover:bg-accent',
                )}
              >
                <span className={g.done ? 'flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600 dark:bg-emerald-900 dark:text-emerald-300' : ICON_TILE}>
                  <Icon className="size-4" aria-hidden />
                </span>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="text-sm leading-snug font-semibold">{GOAL_TITLES[g.key]}</p>
                  <div aria-hidden className="bg-muted h-2 overflow-hidden rounded-full">
                    <div
                      className={cn('h-full rounded-full', g.done ? 'bg-emerald-500' : 'bg-primary-ink')}
                      style={{ width: `${Math.round(g.fraction * 100)}%` }}
                    />
                  </div>
                </div>
                <span className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-3">
                  <span className="text-muted-foreground text-sm tabular-nums">
                    {g.value}/{g.target}
                  </span>
                  {g.done ? (
                    <span className="flex size-7 items-center justify-center rounded-full bg-emerald-500 text-white sm:w-12">
                      <Check className="size-4" aria-label="Đạt mục tiêu" />
                    </span>
                  ) : (
                    <span className="bg-muted text-muted-foreground w-12 rounded-full py-1 text-center text-xs font-semibold tabular-nums">
                      {Math.round(g.fraction * 100)}%
                    </span>
                  )}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
