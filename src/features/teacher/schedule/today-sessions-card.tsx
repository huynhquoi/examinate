import { CalendarClock } from 'lucide-react'
import { OverviewCard, QueryBlock } from '../overview/overview-card'
import type { ClassRow } from '../use-classes'
import { DaySessions } from './day-sessions'
import { dayTitle } from './schedule-month'
import { teachingLabel, vnToday } from './teaching-day'
import { useNow, useSessionsCalendar } from './use-sessions-calendar'

type Props = { classes: ClassRow[]; teacherName: ((id: string) => string) | null }

export function TodaySessionsCard({ classes, teacherName }: Props) {
  const now = useNow()
  const today = vnToday(now)
  const query = useSessionsCalendar(today, today)
  const summary = query.data ? teachingLabel(query.data) : null
  return (
    <OverviewCard
      id="today-sessions"
      title="Lịch dạy hôm nay"
      icon={CalendarClock}
      action={summary && <span className="shrink-0 text-sm font-semibold tabular-nums">{summary}</span>}
    >
      <p className="text-muted-foreground mb-2 text-sm">{dayTitle(today)}</p>
      <div className="min-h-14">
        <QueryBlock query={query} fallback="Không tải được lịch dạy hôm nay.">
          {(sessions) =>
            sessions.length === 0 ? (
              <p className="text-sm">Hôm nay không có buổi dạy nào.</p>
            ) : (
              <DaySessions label="Các buổi dạy hôm nay" sessions={sessions} classes={classes} teacherName={teacherName} now={now} />
            )
          }
        </QueryBlock>
      </div>
    </OverviewCard>
  )
}
