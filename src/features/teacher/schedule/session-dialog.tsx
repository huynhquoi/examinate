import { useState } from 'react'
import { ArrowRightLeft, Ban } from 'lucide-react'
import { DialogFrame } from '@/components/dialog-frame'
import { Button } from '@/components/ui/button'
import { dayTitle, KIND_LABELS, sessionKind, type ScheduleSession } from './schedule-month'
import { SessionChangeForm } from './session-change-form'
import { reasonLabel } from './session-change-reasons'

type Props = {
  session: ScheduleSession
  classEnded: boolean
  onDone: (notice: string, day: string) => void
  onClose: () => void
}

const TITLES = { detail: 'Buổi học', move: 'Dời buổi học', cancel: 'Huỷ buổi học' }

export function SessionDialog({ session, classEnded, onDone, onClose }: Props) {
  const [step, setStep] = useState<'detail' | 'move' | 'cancel'>('detail')
  const [pending, setPending] = useState(false)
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
    session.moved && session.original_date !== null
      ? { label: 'Ngày gốc', value: `${dayTitle(session.original_date)}, ${session.original_time}` }
      : null,
    session.reason !== null ? { label: 'Lý do', value: reasonLabel(session.reason) } : null,
    session.note !== null ? { label: 'Ghi chú', value: session.note } : null,
  ].filter((row) => row !== null)

  return (
    <DialogFrame open onOpenChange={(open) => !open && !pending && onClose()} title={TITLES[step]}>
      {step === 'detail' ? (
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
                <Button type="button" onClick={() => setStep('move')}>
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
          </div>
        </div>
      ) : (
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
