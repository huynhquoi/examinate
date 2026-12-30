import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarDays, Pencil, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatDay } from '../classes/class-dates'
import { ErrorNote } from '../components/error-note'
import { OverviewCard } from '../overview/overview-card'
import { AddSessionDialog } from './add-session-dialog'
import { ScheduleCalendar } from './schedule-calendar'
import { ScheduleFormDialog } from './schedule-form-dialog'
import {
  initialDay, monthOf, sessionCounts, sessionsByDay, slotsLabel, type ClassSchedule, type ScheduleSession,
} from './schedule-month'
import { ScheduleSessionList } from './schedule-session-list'
import { SessionDialog } from './session-dialog'
import { UnmarkedList } from './unmarked-sessions'
import { useClassSchedule } from './use-class-schedule'

type Props = { classId: string; ended: boolean }
type Opened = { type: 'form' } | { type: 'add' } | { type: 'session'; session: ScheduleSession; marking?: boolean }

export function ClassSchedulePanel({ classId, ended }: Props) {
  const query = useClassSchedule(classId)
  return (
    <div data-focus-fallback tabIndex={-1} className="outline-none">
      <OverviewCard id="class-schedule" title="Lịch học" icon={CalendarDays}>
        <div className="min-h-96">
          {query.data === undefined && !query.error && <p className="text-muted-foreground text-sm">Đang tải…</p>}
          <ErrorNote error={query.error} fallback="Không tải được lịch học." />
          {query.data !== undefined && <ScheduleBody classId={classId} schedule={query.data} ended={ended || query.data.ended} />}
        </div>
      </OverviewCard>
    </div>
  )
}

function ScheduleBody({ classId, schedule, ended }: Props & { schedule: ClassSchedule }) {
  const [picked, setPicked] = useState<string | null>(null)
  const [opened, setOpened] = useState<Opened | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const byDay = useMemo(() => sessionsByDay(schedule.sessions), [schedule.sessions])
  const day = picked ?? initialDay(schedule)
  const { held, remaining } = sessionCounts(schedule.sessions)

  const noticeRef = useRef<HTMLParagraphElement>(null)

  // The refetch replaces the button that opened the dialog; the timer lets the dialog hand its focus back first.
  useEffect(() => {
    if (notice === null) return
    const timer = setTimeout(() => noticeRef.current?.focus(), 0)
    return () => clearTimeout(timer)
  }, [notice])

  const open = (next: Opened) => {
    setNotice(null)
    setOpened(next)
  }
  const close = () => setOpened(null)
  const done = (text: string, goTo?: string) => {
    setNotice(text)
    setPicked(goTo ?? null)
    close()
  }

  return (
    <div className="space-y-5">
      <p
        ref={noticeRef}
        role="status"
        tabIndex={-1}
        className={notice === null ? 'sr-only' : 'bg-success-soft text-success-soft-foreground rounded-lg p-3 text-sm outline-none'}
      >
        {notice}
      </p>
      {schedule.planned === null ? (
        <div className="flex flex-col items-center gap-4 py-12 text-center">
          <p className="text-muted-foreground max-w-md text-sm">
            {ended
              ? 'Lớp đã kết thúc và chưa từng đặt lịch học.'
              : 'Chọn các buổi cố định trong tuần và số buổi của khoá, app sẽ xếp lịch và tính ngày dự kiến kết thúc.'}
          </p>
          {!ended && <Button onClick={() => open({ type: 'form' })}>Đặt lịch học</Button>}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <p className="font-medium">
                {[
                  `${schedule.planned} buổi dự kiến`,
                  `Đã qua ${held}`,
                  `Còn ${remaining}`,
                  schedule.ends_on === null ? null : `Dự kiến kết thúc ${formatDay(schedule.ends_on)}`,
                ].filter(Boolean).join(' · ')}
              </p>
              <p className="text-muted-foreground text-sm">Cố định {slotsLabel(schedule.slots)}</p>
            </div>
            {!ended && (
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => open({ type: 'form' })}>
                  <Pencil />
                  Sửa lịch
                </Button>
                <Button onClick={() => open({ type: 'add' })}>
                  <Plus />
                  Thêm buổi
                </Button>
              </div>
            )}
          </div>
          <UnmarkedList sessions={schedule.sessions} onOpen={(session) => open({ type: 'session', session, marking: true })} />
          <div>
            <ScheduleCalendar byDay={byDay} today={schedule.today} day={day} onDay={setPicked} onOpen={(session) => open({ type: 'session', session })} />
            <ScheduleSessionList byDay={byDay} month={monthOf(day)} onOpen={(session) => open({ type: 'session', session })} />
          </div>
        </>
      )}
      {opened?.type === 'form' && <ScheduleFormDialog classId={classId} schedule={schedule} onDone={done} onClose={close} />}
      {opened?.type === 'add' && <AddSessionDialog classId={classId} day={day} slots={schedule.slots} onDone={done} onClose={close} />}
      {opened?.type === 'session' && (
        <SessionDialog
          session={opened.session}
          classEnded={ended}
          initialStep={opened.marking ? 'attendance' : 'detail'}
          onDone={done}
          onClose={close}
        />
      )}
    </div>
  )
}
