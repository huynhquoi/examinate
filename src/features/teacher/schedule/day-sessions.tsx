import { Ban, Check, CirclePlay, Clock, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { formatDay } from '../classes/class-dates'
import { useManageBase } from '../staff-role'
import type { ClassRow } from '../use-classes'
import type { CalendarSession } from './schedule-month'
import { PHASE_LABELS, sessionPhase, timeRange, type SessionPhase } from './teaching-day'

const PHASE_STYLE: Record<SessionPhase, { icon: LucideIcon; className: string }> = {
  ongoing: { icon: CirclePlay, className: 'bg-success-soft text-success-soft-foreground' },
  upcoming: { icon: Clock, className: 'bg-primary-soft text-primary-soft-foreground' },
  past: { icon: Check, className: 'bg-muted text-foreground' },
  cancelled: { icon: Ban, className: 'border border-destructive/50 text-destructive' },
}

function changeNote({ status, moved, source, original_date, original_time }: CalendarSession): string | null {
  if (status === 'cancelled') return null
  if (moved) return original_date === null ? 'Đã dời' : `Dời từ ${original_time} ngày ${formatDay(original_date)}`
  return source === 'added' ? 'Buổi thêm' : null
}

type Props = {
  label: string
  sessions: CalendarSession[]
  classes: ClassRow[]
  teacherName: ((id: string) => string) | null
  now: number
}

export function DaySessions({ label, sessions, classes, teacherName, now }: Props) {
  const base = useManageBase()
  const byId = new Map(classes.map((c) => [c.id, c]))
  return (
    <ol aria-label={label} className="divide-border divide-y">
      {sessions.map((session) => {
        const row = byId.get(session.class_id)
        if (!row) return null
        const phase = sessionPhase(session, now)
        const { icon: Icon, className } = PHASE_STYLE[phase]
        const details = [teacherName?.(row.teacherId), changeNote(session)].filter(Boolean).join(' · ')
        return (
          <li key={session.id} className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-1 py-2">
            <span className={cn('w-28 shrink-0 font-semibold tabular-nums', phase === 'cancelled' && 'text-muted-foreground line-through')}>
              {timeRange(session)}
            </span>
            <span className="order-last min-w-0 basis-full sm:order-none sm:flex-1 sm:basis-0">
              <Link
                to={`${base}/classes/${row.id}?tab=schedule`}
                className="focus-visible:ring-ring inline-flex min-h-11 items-center rounded-md font-medium break-words outline-none hover:underline focus-visible:ring-2 sm:min-h-8 pointer-coarse:min-h-11"
              >
                {row.name}
              </Link>
              {details !== '' && <span className="text-muted-foreground block text-xs">{details}</span>}
            </span>
            <span className={cn('ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium', className)}>
              <Icon aria-hidden className="size-3.5" />
              {PHASE_LABELS[phase]}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
