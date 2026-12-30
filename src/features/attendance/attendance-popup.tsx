import { useCallback, useEffect, useState } from 'react'
import { DialogFrame } from '@/components/dialog-frame'
import { AttendanceForm } from './attendance-form'
import { sessionWhen } from './session-when'
import { useAttendanceDue } from './use-attendance-due'

const NOTICE_MS = 5_000

export function AttendancePopup({ userId }: { userId: string }) {
  const { active, snooze, close, holding } = useAttendanceDue(userId)
  const [notice, setNotice] = useState<string | null>(null)

  const setHolding = useCallback((hold: boolean) => void (holding.current = hold), [holding])

  useEffect(() => {
    if (notice === null) return
    const timer = setTimeout(() => setNotice(null), NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notice])

  return (
    <>
      <p
        role="status"
        className={
          notice === null
            ? 'sr-only'
            : 'bg-success-soft text-success-soft-foreground fixed inset-x-3 bottom-4 z-40 mx-auto w-fit rounded-lg px-4 py-3 text-sm shadow-lg'
        }
      >
        {notice}
      </p>
      {active !== null && (
        <DialogFrame
          key={active.id}
          open
          focusTitle
          keepOnOutsideClick
          onOpenChange={(open) => !open && !holding.current && snooze(active.id)}
          title={`Điểm danh: ${active.class_name}`}
        >
          <AttendanceForm
            sessionId={active.id}
            when={sessionWhen(active)}
            cancelLabel="Để sau"
            onCancel={() => snooze(active.id)}
            onHoldChange={setHolding}
            onSaved={(text) => {
              setNotice(text)
              close()
            }}
          />
        </DialogFrame>
      )}
    </>
  )
}
