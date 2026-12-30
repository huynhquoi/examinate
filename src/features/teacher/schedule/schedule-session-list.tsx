import { cn } from '@/lib/utils'
import { dayTitle, monthLabel, monthOf, sessionKind, sessionLabel, type ScheduleSession } from './schedule-month'
import { KIND_STYLE } from './session-kind-style'

type Props = { byDay: Map<string, ScheduleSession[]>; month: string; onOpen: (session: ScheduleSession) => void }

// Small screens only: the month grid there has room for dots, not for times.
export function ScheduleSessionList({ byDay, month, onOpen }: Props) {
  const sessions = [...byDay].filter(([day]) => monthOf(day) === month).flatMap(([, list]) => list)
  return (
    <div className="mt-4 sm:hidden">
      {sessions.length === 0 ? (
        <p className="text-muted-foreground text-sm">{monthLabel(month)} không có buổi học nào.</p>
      ) : (
        <ul aria-label={`Các buổi trong ${monthLabel(month)}`} className="space-y-2">
          {sessions.map((session) => {
            const kind = sessionKind(session)
            const { icon: Icon, chip } = KIND_STYLE[kind]
            return (
              <li key={session.id}>
                <button
                  type="button"
                  onClick={() => onOpen(session)}
                  className="border-border focus-visible:ring-ring flex min-h-14 w-full items-center gap-3 rounded-lg border p-3 text-left outline-none focus-visible:ring-2"
                >
                  <span aria-hidden className={cn('flex size-8 shrink-0 items-center justify-center rounded-md', chip)}>
                    <Icon className="size-4" />
                  </span>
                  <span className="min-w-0">
                    <span className={cn('block text-sm font-medium', kind === 'cancelled' && 'line-through')}>{dayTitle(session.date)}</span>
                    <span className="text-muted-foreground block text-xs">{sessionLabel(session)}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
