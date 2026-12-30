import { useRef, type KeyboardEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  dayTitle, KIND_LABELS, monthGrid, monthLabel, monthOf, nextDay, sessionKind, sessionLabel, WEEKDAY_LONG, WEEKDAY_SHORT,
  type ScheduleSession,
} from './schedule-month'
import { KIND_STYLE } from './session-kind-style'

type AnySession = Omit<ScheduleSession, 'reason' | 'note'>

type Props<T extends AnySession> = {
  byDay: Map<string, T[]>
  today: string
  day: string
  onDay: (day: string) => void
  // Without onOpen the grid only picks a day; the caller lists that day's sessions.
  onOpen?: (session: T) => void
  nameOf?: (session: T) => string
}

const MAX_NAMED_CHIPS = 3
const CHIP = 'w-full rounded-md px-1.5 py-1 text-left text-xs'

const FOCUS = 'focus-visible:ring-ring outline-none focus-visible:ring-2'

function ChipText({ session, caption }: { session: AnySession; caption: ReactNode }) {
  const kind = sessionKind(session)
  const { icon: Icon } = KIND_STYLE[kind]
  return (
    <>
      <span className={cn('flex items-center gap-1 font-medium tabular-nums', kind === 'cancelled' && 'line-through')}>
        <Icon aria-hidden className="size-3 shrink-0" />
        {session.time}
      </span>
      <span className="block truncate">{caption}</span>
    </>
  )
}

function SessionChip({ session, tabbable, onOpen }: { session: AnySession; tabbable: boolean; onOpen: () => void }) {
  const kind = sessionKind(session)
  return (
    <button
      type="button"
      tabIndex={tabbable ? 0 : -1}
      aria-label={sessionLabel(session)}
      onClick={(e) => {
        e.stopPropagation()
        onOpen()
      }}
      className={cn(CHIP, 'hidden cursor-pointer transition-opacity duration-150 hover:opacity-80 motion-reduce:transition-none sm:block pointer-coarse:min-h-11', KIND_STYLE[kind].chip, FOCUS)}
    >
      <ChipText session={session} caption={KIND_LABELS[kind]} />
    </button>
  )
}

export function ScheduleCalendar<T extends AnySession>({ byDay, today, day, onDay, onOpen, nameOf }: Props<T>) {
  const grid = useRef<HTMLDivElement>(null)
  const month = monthOf(day)
  const label = (session: T) => [nameOf?.(session), sessionLabel(session)].filter(Boolean).join(', ')
  const cellOf = (key: string) => grid.current?.querySelector<HTMLElement>(`[data-day="${key}"]`)

  const onKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement
    const from = target.closest<HTMLElement>('[data-day]')
    if (!from?.dataset.day) return
    if (from !== target) {
      // Enter and Space on a session button stay native.
      if (e.key === 'Enter' || e.key === ' ') return
      if (e.key === 'Escape') {
        onDay(from.dataset.day)
        from.focus()
        return
      }
    }
    if (e.key === 'Enter' || e.key === ' ') {
      // Always prevented: Space would scroll the page.
      e.preventDefault()
      const sessions = byDay.get(day) ?? []
      if (sessions.length === 0 || !onOpen) return
      if (sessions.length === 1) onOpen(sessions[0])
      else cellOf(day)?.querySelector('button')?.focus()
      return
    }
    const next = nextDay(e.key, from.dataset.day)
    if (next === null) return
    e.preventDefault()
    // Draw now, so focus has moved before a fast second key press.
    flushSync(() => onDay(next))
    cellOf(next)?.focus()
  }

  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <h3 aria-live="polite" className="mr-auto text-base font-semibold">
          {monthLabel(month)}
        </h3>
        <Button type="button" variant="outline" size="sm" onClick={() => onDay(today)}>
          Hôm nay
        </Button>
        <Button type="button" variant="outline" size="icon-sm" aria-label="Tháng trước" onClick={() => onDay(nextDay('PageUp', day) ?? day)}>
          <ChevronLeft />
        </Button>
        <Button type="button" variant="outline" size="icon-sm" aria-label="Tháng sau" onClick={() => onDay(nextDay('PageDown', day) ?? day)}>
          <ChevronRight />
        </Button>
      </div>
      <div ref={grid} role="grid" aria-label={`Lịch học ${monthLabel(month)}`} onKeyDown={onKeyDown} className="border-border overflow-hidden rounded-lg border">
        <div role="row" className="bg-muted/50 grid grid-cols-7">
          {WEEKDAY_SHORT.map((label, i) => (
            <span key={label} role="columnheader" aria-label={WEEKDAY_LONG[i]} className="text-muted-foreground py-2 text-center text-xs font-medium">
              {label}
            </span>
          ))}
        </div>
        {monthGrid(month).map((week) => (
          <div key={week[0]} role="row" className="divide-border border-border grid grid-cols-7 divide-x border-t">
            {week.map((key) => {
              const sessions = byDay.get(key) ?? []
              const current = key === day
              return (
                <div
                  key={key}
                  role="gridcell"
                  data-day={key}
                  tabIndex={current ? 0 : -1}
                  aria-selected={current}
                  aria-current={key === today ? 'date' : undefined}
                  aria-label={[dayTitle(key), key === today ? 'hôm nay' : null, ...sessions.map(label)].filter(Boolean).join('. ')}
                  onClick={() => {
                    onDay(key)
                    if (sessions.length === 1) onOpen?.(sessions[0])
                  }}
                  className={cn(
                    'min-h-12 min-w-0 space-y-1 p-1 transition-colors duration-150 focus-visible:ring-inset motion-reduce:transition-none sm:min-h-24 sm:p-1.5',
                    FOCUS,
                    (!onOpen || sessions.length > 0) && 'cursor-pointer',
                    current && 'bg-muted/60',
                  )}
                >
                  <span
                    className={cn(
                      'mx-auto flex size-6 items-center justify-center rounded-full text-xs tabular-nums sm:mx-0',
                      monthOf(key) !== month && 'text-muted-foreground',
                      key === today && 'border-primary text-primary-ink border-2 font-bold',
                    )}
                  >
                    {Number(key.slice(8))}
                  </span>
                  <span aria-hidden className="flex flex-wrap justify-center gap-0.5 sm:hidden">
                    {sessions.map((session) => (
                      <span key={session.id} className={cn('size-2 rounded-full', KIND_STYLE[sessionKind(session)].dot)} />
                    ))}
                  </span>
                  {onOpen
                    ? sessions.map((session) => (
                        <SessionChip key={session.id} session={session} tabbable={current && sessions.length > 1} onOpen={() => onOpen(session)} />
                      ))
                    : sessions.slice(0, MAX_NAMED_CHIPS).map((session) => (
                        <span key={session.id} aria-hidden className={cn(CHIP, 'hidden sm:block', KIND_STYLE[sessionKind(session)].chip)}>
                          <ChipText session={session} caption={nameOf?.(session)} />
                        </span>
                      ))}
                  {!onOpen && sessions.length > MAX_NAMED_CHIPS && (
                    <span aria-hidden className="text-muted-foreground hidden px-1.5 text-xs sm:block">
                      +{sessions.length - MAX_NAMED_CHIPS} buổi
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}
