import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ErrorNote } from '../components/error-note'
import { formatDay } from '../classes/class-dates'
import type { ScheduleSession } from './schedule-month'
import { CHANGE_REASONS, NOTE_MAX } from './session-change-reasons'
import { SessionTimeFields, type TimeDraft } from './session-time-fields'
import { useScheduleAction, type ScheduleAction } from './use-class-schedule'

type Props = {
  mode: 'move' | 'cancel'
  session: ScheduleSession
  onPendingChange: (pending: boolean) => void
  onBack: () => void
  onDone: (notice: string, day: string) => void
}

export function SessionChangeForm({ mode, session, onPendingChange, onBack, onDone }: Props) {
  const [draft, setDraft] = useState<TimeDraft>({
    date: session.date,
    time: session.time,
    duration: String(session.duration_minutes),
  })
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const save = useScheduleAction()
  const noteRequired = reason === 'other'

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (save.isPending) return
    const change = { sessionId: session.id, reason, note }
    const action: ScheduleAction =
      mode === 'cancel'
        ? { type: 'cancel', ...change }
        : { type: 'move', ...change, date: draft.date, time: draft.time, duration: Number(draft.duration) }
    onPendingChange(true)
    save.mutate(action, {
      onSettled: () => onPendingChange(false),
      onSuccess: () =>
        mode === 'cancel'
          ? onDone(`Đã huỷ buổi ${formatDay(session.date)}. App đã thêm một buổi bù ở cuối khoá.`, session.date)
          : onDone(`Đã dời buổi ${formatDay(session.date)} sang ${draft.time} ngày ${formatDay(draft.date)}.`, draft.date),
    })
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {mode === 'move' ? (
        <SessionTimeFields draft={draft} disabled={save.isPending} onChange={setDraft} />
      ) : (
        <p className="text-sm">App sẽ thêm một buổi bù ở cuối khoá, nên tổng số buổi không đổi.</p>
      )}
      <fieldset disabled={save.isPending} className="space-y-1.5">
        <legend className="mb-1.5 text-sm font-medium">Lý do</legend>
        <div className="flex flex-wrap gap-2">
          {CHANGE_REASONS.map(({ value, label }) => (
            <label key={value} className="relative">
              <input
                type="radio"
                name="session-reason"
                required
                value={value}
                checked={reason === value}
                onChange={() => setReason(value)}
                className="peer absolute inset-0 size-full cursor-pointer opacity-0"
              />
              <span className="border-input peer-checked:border-primary peer-checked:bg-primary-soft peer-checked:text-primary-soft-foreground peer-checked:font-medium peer-focus-visible:ring-ring/50 flex min-h-9 items-center rounded-md border px-3 text-sm transition-colors duration-150 peer-focus-visible:ring-[3px] pointer-coarse:min-h-11 motion-reduce:transition-none">
                {label}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="space-y-1.5">
        <Label htmlFor="session-note">{noteRequired ? 'Ghi rõ lý do' : 'Ghi chú (không bắt buộc)'}</Label>
        <Textarea
          id="session-note"
          value={note}
          required={noteRequired}
          maxLength={NOTE_MAX}
          disabled={save.isPending}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
      <ErrorNote error={save.error} fallback="Không lưu được. Thử lại." />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onBack} disabled={save.isPending}>
          Quay lại
        </Button>
        <Button type="submit" variant={mode === 'cancel' ? 'destructive' : 'default'} disabled={save.isPending}>
          {save.isPending ? 'Đang lưu…' : mode === 'cancel' ? 'Huỷ buổi học' : 'Dời buổi'}
        </Button>
      </div>
    </form>
  )
}
