import { useState } from 'react'
import { ArrowRightLeft, Ban, ClipboardCheck } from 'lucide-react'
import { DialogFrame } from '@/components/dialog-frame'
import { Button } from '@/components/ui/button'
import { AttendanceForm } from '@/features/attendance/attendance-form'
import { sessionWhen } from '@/features/attendance/session-when'
import { dayTitle, KIND_LABELS, sessionKind, type ScheduleSession } from './schedule-month'
import { SessionChangeForm } from './session-change-form'
import { reasonLabel } from './session-change-reasons'

type Step = 'detail' | 'move' | 'cancel' | 'attendance'

type Props = {
  session: ScheduleSession
  classEnded: boolean
  initialStep?: Step
  onDone: (notice: string, day: string) => void
  onClose: () => void
}

const TITLES: Record<Step, string> = { detail: 'Buổi học', move: 'Dời buổi học', cancel: 'Huỷ buổi học', attendance: 'Điểm danh' }

export function SessionDialog({ session, classEnded, initialStep = 'detail', onDone, onClose }: Props) {
  const [step, setStep] = useState<Step>(initialStep)
  const [pending, setPending] = useState(false) // also true while the attendance form has unsaved choices
  const kind = sessionKind(session)
  const cancelled = kind === 'cancelled'
  const locked = classEnded
    ? 'Lớp đã kết thúc nên lịch chỉ để xem.'
    : session.marked
      ? 'Buổi này đã điểm danh nên không dời hay huỷ được.'
      : null

  const rows = [
    { label: 'Thời gian', value: `${dayTitle(session.date)}, ${session.time}` },
    { label: 'Thời lượng', value: `${session.duration_minutes} phút` },
    {
      label: 'Trạng thái',
      value: cancelled || kind === 'past' || kind === 'upcoming'
        ? KIND_LABELS[kind]
        : `${KIND_LABELS[kind]}, ${session.past ? 'đã qua' : 'sắp tới'}`,
    },
    session.marked ? { label: 'Điểm danh', value: `Có mặt ${session.present} · Nghỉ ${session.absent}` } : null,
    session.moved && session.original_date !== null
      ? { label: 'Ngày gốc', value: `${dayTitle(session.original_date)}, ${session.original_time}` }
      : null,
    session.reason !== null ? { label: 'Lý do', value: reasonLabel(session.reason) } : null,
    session.note !== null ? { label: 'Ghi chú', value: session.note } : null,
  ].filter((row) => row !== null)

  return (
    <DialogFrame open keepOnOutsideClick={step === 'attendance'} onOpenChange={(open) => !open && !pending && onClose()} title={TITLES[step]}>
      {step === 'attendance' && (
        <AttendanceForm
          sessionId={session.id}
          when={sessionWhen(session)}
          cancelLabel={initialStep === 'attendance' ? 'Đóng' : 'Quay lại'}
          onCancel={() => (initialStep === 'attendance' ? onClose() : setStep('detail'))}
          onHoldChange={setPending}
          onSaved={(notice) => onDone(notice, session.date)}
        />
      )}
      {step === 'detail' && (
        <div className="space-y-5">
          <dl className="space-y-3 text-sm">
            {rows.map(({ label, value }) => (
              <div key={label} className="grid grid-cols-[6rem_minmax(0,1fr)] gap-3">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-medium break-words whitespace-pre-line">{value}</dd>
              </div>
            ))}
          </dl>
          {!cancelled && locked !== null && <p className="text-muted-foreground text-sm">{locked}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            {!cancelled && locked === null && (
              <>
                <Button type="button" variant="outline" onClick={() => setStep('cancel')}>
                  <Ban />
                  Huỷ buổi
                </Button>
                <Button type="button" variant={session.markable ? 'outline' : 'default'} onClick={() => setStep('move')}>
                  <ArrowRightLeft />
                  Dời buổi
                </Button>
              </>
            )}
            {(cancelled || locked !== null) && (
              <Button type="button" variant="outline" onClick={onClose}>
                Đóng
              </Button>
            )}
            {session.markable && (
              <Button type="button" onClick={() => setStep('attendance')}>
                <ClipboardCheck />
                {session.marked ? 'Sửa điểm danh' : 'Điểm danh'}
              </Button>
            )}
          </div>
        </div>
      )}
      {(step === 'move' || step === 'cancel') && (
        <div className="space-y-4">
          <p className="text-muted-foreground text-sm">
            {dayTitle(session.date)}, {session.time}
          </p>
          <SessionChangeForm
            mode={step}
            session={session}
            onPendingChange={setPending}
            onBack={() => setStep('detail')}
            onDone={onDone}
          />
        </div>
      )}
    </DialogFrame>
  )
}
