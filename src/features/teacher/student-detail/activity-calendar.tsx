import { useRef, useState, type KeyboardEvent } from 'react'
import { CalendarDays } from 'lucide-react'
import { cn } from '@/lib/utils'
import { OverviewCard, QueryBlock } from '../overview/overview-card'
import { calendarRows, cellDetail, cellLabel, LEVELS, levelOf, monthLabels, nextIndex, weekdayLabel, workOf } from './calendar-weeks'
import { useStudentCalendar, type StudentCalendar } from './use-student-detail'

const ROW = 'grid grid-cols-[1.75rem_repeat(12,minmax(0,1fr))] items-center gap-1'

function CalendarGrid({ days }: { days: StudentCalendar['days'] }) {
  const [picked, setPicked] = useState(days.length - 1)
  const [hovered, setHovered] = useState<number | null>(null)
  const grid = useRef<HTMLDivElement>(null)
  // A refetch can never leave the picked cell outside the list.
  const current = Math.min(picked, days.length - 1)
  // Hover only changes the text below the grid; the keyboard position stays put.
  const shown = days[hovered ?? current] ?? days[current]
  const detail = cellDetail(shown)

  const onKeyDown = (e: KeyboardEvent) => {
    const next = nextIndex(e.key, current, days.length)
    if (next === null) return
    e.preventDefault()
    setPicked(next)
    setHovered(null)
    grid.current?.querySelector<HTMLElement>(`[data-index="${next}"]`)?.focus()
  }

  return (
    <div className="max-w-md">
      <div aria-hidden className={cn(ROW, 'text-muted-foreground mb-1 text-xs')}>
        <span />
        {monthLabels(days).map((label, i) => (
          <span key={i} className="whitespace-nowrap">
            {label}
          </span>
        ))}
      </div>
      <div ref={grid} role="grid" aria-label="Lịch hoạt động 12 tuần" className="space-y-1" onKeyDown={onKeyDown} onMouseLeave={() => setHovered(null)}>
        {calendarRows(days).map((row) => (
          <div key={row[0].index} role="row" className={ROW}>
            <span role="rowheader" className="text-muted-foreground text-xs">
              {weekdayLabel(row[0].day.day)}
            </span>
            {row.map(({ day, index }) => (
              <span
                key={day.day}
                role="gridcell"
                data-index={index}
                tabIndex={index === current ? 0 : -1}
                aria-label={[cellLabel(day), cellDetail(day)].filter(Boolean).join('. ')}
                aria-selected={index === current}
                onClick={() => setPicked(index)}
                onMouseEnter={() => setHovered(index)}
                className={cn(
                  'focus-visible:ring-ring block aspect-square rounded-[4px] outline-none focus-visible:ring-2 focus-visible:ring-offset-1',
                  LEVELS[levelOf(workOf(day))].className,
                  index === current && 'ring-foreground/60 ring-1',
                )}
              />
            ))}
          </div>
        ))}
      </div>
      <p className="mt-3 min-h-10 text-sm">
        <span className="font-medium">{cellLabel(shown)}</span>
        {detail && <span className="text-muted-foreground block text-xs leading-5">{detail}</span>}
      </p>
    </div>
  )
}

export function ActivityCalendarCard({ studentId }: { studentId: string }) {
  const calendar = useStudentCalendar(studentId)
  return (
    <OverviewCard id="student-calendar" title="Lịch hoạt động 12 tuần" icon={CalendarDays}>
      <QueryBlock query={calendar} fallback="Không tải được lịch hoạt động.">
        {({ days, streak }) => (
          <div className="flex flex-col gap-6 lg:flex-row lg:gap-10">
            <div className="min-w-0 grow lg:max-w-md">
              <CalendarGrid days={days} />
            </div>
            <div className="space-y-5">
              <dl className="flex gap-8">
                {[
                  { label: 'Chuỗi hiện tại', value: streak.current },
                  { label: 'Chuỗi dài nhất', value: streak.longest },
                ].map(({ label, value }) => (
                  <div key={label}>
                    <dt className="text-muted-foreground text-xs">{label}</dt>
                    <dd className="text-2xl font-bold tabular-nums">{value} ngày</dd>
                  </div>
                ))}
              </dl>
              <ul aria-label="Chú thích màu" className="space-y-1.5 text-xs">
                {LEVELS.map(({ label, className }) => (
                  <li key={label} className="flex items-center gap-2">
                    <span aria-hidden className={cn('size-4 shrink-0 rounded-[4px]', className)} />
                    {label}
                  </li>
                ))}
              </ul>
              <p className="text-muted-foreground max-w-xs text-xs leading-5">
                Lịch đếm số việc đã xong, không phải kết quả. Ôn flashcard trong một ngày tính là một việc.
              </p>
            </div>
          </div>
        )}
      </QueryBlock>
    </OverviewCard>
  )
}
