import { useState } from 'react'
import { DialogFrame } from '@/components/dialog-frame'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ErrorNote } from '../components/error-note'
import { formatDay } from '../classes/class-dates'
import { DEFAULT_DURATION, DEFAULT_TIME } from './schedule-limits'
import type { ScheduleSlot } from './schedule-month'
import { NOTE_MAX } from './session-change-reasons'
import { SessionTimeFields, type TimeDraft } from './session-time-fields'
import { useScheduleAction } from './use-class-schedule'

type Props = {
  classId: string
  day: string
  slots: ScheduleSlot[]
  onDone: (notice: string, day: string) => void
  onClose: () => void
}

export function AddSessionDialog({ classId, day, slots, onDone, onClose }: Props) {
  const [draft, setDraft] = useState<TimeDraft>({
    date: day,
    time: slots[0]?.starts_at ?? DEFAULT_TIME,
    duration: String(slots[0]?.duration_minutes ?? DEFAULT_DURATION),
  })
  const [note, setNote] = useState('')
  const save = useScheduleAction()

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (save.isPending) return
    save.mutate(
      { type: 'add', classId, date: draft.date, time: draft.time, duration: Number(draft.duration), note },
      { onSuccess: () => onDone(`Đã thêm buổi lúc ${draft.time} ngày ${formatDay(draft.date)}.`, draft.date) },
    )
  }

  return (
    <DialogFrame open onOpenChange={(open) => !open && !save.isPending && onClose()} title="Thêm buổi học">
      <form onSubmit={submit} className="space-y-4">
        <p className="text-muted-foreground text-sm">
          Buổi thêm tính vào số buổi dự kiến. App bỏ bớt một buổi cố định ở cuối khoá; không còn buổi nào để bỏ thì số buổi dự kiến tăng 1.
        </p>
        <SessionTimeFields draft={draft} disabled={save.isPending} onChange={setDraft} />
        <div className="space-y-1.5">
          <Label htmlFor="session-note">Ghi chú (không bắt buộc)</Label>
          <Textarea
            id="session-note"
            value={note}
            maxLength={NOTE_MAX}
            disabled={save.isPending}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
        <ErrorNote error={save.error} fallback="Không thêm được buổi. Thử lại." />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
            Huỷ
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? 'Đang lưu…' : 'Thêm buổi'}
          </Button>
        </div>
      </form>
    </DialogFrame>
  )
}
