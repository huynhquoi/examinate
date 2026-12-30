import { useEffect, useRef, useState } from 'react'
import { ClipboardCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { sessionWhen } from '@/features/attendance/session-when'
import type { ScheduleSession } from './schedule-month'
import { SessionDialog } from './session-dialog'
import { useClassSchedule } from './use-class-schedule'

const VISIBLE = 5

type ListProps = { sessions: ScheduleSession[]; onOpen: (session: ScheduleSession) => void }

export function UnmarkedList({ sessions, onOpen }: ListProps) {
  const [all, setAll] = useState(false)
  const unmarked = sessions
    .filter((session) => session.unmarked)
    .sort((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`))
  if (unmarked.length === 0) return null

  return (
    <section aria-labelledby="unmarked-sessions" className="border-border bg-card rounded-lg border p-4">
      <h3 id="unmarked-sessions" className="text-sm font-semibold">
        Chưa điểm danh ({unmarked.length})
      </h3>
      <ul className="divide-border mt-1 divide-y">
        {(all ? unmarked : unmarked.slice(0, VISIBLE)).map((session) => {
          const when = sessionWhen(session)
          return (
            <li key={session.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="text-sm">{when}</span>
              <Button variant="outline" className="min-h-11" aria-label={`Điểm danh ${when}`} onClick={() => onOpen(session)}>
                <ClipboardCheck />
                Điểm danh
              </Button>
            </li>
          )
        })}
      </ul>
      {!all && unmarked.length > VISIBLE && (
        <Button variant="ghost" className="mt-1 min-h-11" onClick={() => setAll(true)}>
          Xem tất cả {unmarked.length} buổi
        </Button>
      )}
    </section>
  )
}

export function UnmarkedSessions({ classId }: { classId: string }) {
  const { data } = useClassSchedule(classId)
  const [opened, setOpened] = useState<ScheduleSession | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const noticeRef = useRef<HTMLParagraphElement>(null)

  // The saved row leaves the list with its button, so the focus moves to the notice.
  useEffect(() => {
    if (notice === null) return
    const timer = setTimeout(() => noticeRef.current?.focus(), 0)
    return () => clearTimeout(timer)
  }, [notice])

  return (
    <>
      <p
        ref={noticeRef}
        role="status"
        tabIndex={-1}
        className={notice === null ? 'sr-only' : 'bg-success-soft text-success-soft-foreground rounded-lg p-3 text-sm outline-none'}
      >
        {notice}
      </p>
      {data !== undefined && (
        <UnmarkedList
          sessions={data.sessions}
          onOpen={(session) => {
            setNotice(null)
            setOpened(session)
          }}
        />
      )}
      {opened !== null && (
        <SessionDialog
          session={opened}
          classEnded={data?.ended ?? false}
          initialStep="attendance"
          onDone={(text) => {
            setNotice(text)
            setOpened(null)
          }}
          onClose={() => setOpened(null)}
        />
      )}
    </>
  )
}
