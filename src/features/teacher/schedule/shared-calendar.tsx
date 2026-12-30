import { useMemo, useState } from 'react'
import { CalendarDays } from 'lucide-react'
import { OverviewCard, QueryBlock } from '../overview/overview-card'
import type { ClassRow } from '../use-classes'
import { DaySessions } from './day-sessions'
import { ScheduleCalendar } from './schedule-calendar'
import { dayTitle, monthGrid, monthOf, sessionsByDay } from './schedule-month'
import { teachingLabel, vnToday } from './teaching-day'
import { useNow, useSessionsCalendar } from './use-sessions-calendar'

type Props = { classes: ClassRow[]; teacherName: ((id: string) => string) | null }

export function SharedCalendar({ classes, teacherName }: Props) {
  const now = useNow()
  const today = vnToday(now)
  const [picked, setPicked] = useState<string | null>(null)
  const day = picked ?? today
  const days = monthGrid(monthOf(day)).flat()
  const query = useSessionsCalendar(days[0], days[days.length - 1])
  const names = useMemo(() => new Map(classes.map((c) => [c.id, c.name])), [classes])
  const byDay = useMemo(() => sessionsByDay((query.data ?? []).filter((s) => names.has(s.class_id))), [query.data, names])
  const sessions = byDay.get(day) ?? []
  const summary = teachingLabel(sessions)

  return (
    <OverviewCard id="shared-calendar" title="Lịch dạy các lớp" icon={CalendarDays}>
      <QueryBlock query={query} fallback="Không tải được lịch dạy.">
        {() => (
          <>
            <ScheduleCalendar byDay={byDay} today={today} day={day} onDay={setPicked} nameOf={(s) => names.get(s.class_id) ?? ''} />
            <div className="mt-5">
              <h3 aria-live="polite" className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3 font-semibold">
                {dayTitle(day)}
                {summary && <span className="text-sm tabular-nums">{summary}</span>}
              </h3>
              {sessions.length === 0 ? (
                <p className="text-muted-foreground py-2 text-sm">Không có buổi dạy nào trong ngày này.</p>
              ) : (
                <DaySessions label={`Các buổi dạy ${dayTitle(day)}`} sessions={sessions} classes={classes} teacherName={teacherName} now={now} />
              )}
            </div>
          </>
        )}
      </QueryBlock>
    </OverviewCard>
  )
}
