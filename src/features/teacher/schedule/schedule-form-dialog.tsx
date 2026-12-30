import { useEffect, useState } from 'react'
import { DialogFrame } from '@/components/dialog-frame'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ErrorNote } from '../components/error-note'
import { formatDay } from '../classes/class-dates'
import { draftOf, inputOf } from './schedule-draft'
import { DAY_MAX, DAY_MIN, PLANNED_MAX } from './schedule-limits'
import type { ClassSchedule } from './schedule-month'
import { ScheduleWeekdayFields } from './schedule-weekday-fields'
import { useScheduleAction, useSchedulePreview } from './use-class-schedule'

type Props = { classId: string; schedule: ClassSchedule; onDone: (notice: string) => void; onClose: () => void }

const PREVIEW_DELAY_MS = 300

export function ScheduleFormDialog({ classId, schedule, onDone, onClose }: Props) {
  const [draft, setDraft] = useState(() => draftOf(schedule))
  const [asked, setAsked] = useState(() => inputOf(draft))
  const [noDay, setNoDay] = useState(false)
  const [clearing, setClearing] = useState(false)
  const save = useScheduleAction()
  const preview = useSchedulePreview(classId, asked)
  const editing = schedule.planned !== null
  const started = schedule.sessions.some((s) => s.past)

  useEffect(() => {
    const timer = setTimeout(() => setAsked(inputOf(draft)), PREVIEW_DELAY_MS)
    return () => clearTimeout(timer)
  }, [draft])

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (save.isPending) return
    const input = inputOf(draft)
    setNoDay(!draft.rows.some((row) => row.on))
    if (input === null) return
    save.mutate({ type: 'set', classId, input }, { onSuccess: () => onDone(editing ? 'Đã lưu lịch học.' : 'Đã đặt lịch học.') })
  }

  const close = (open: boolean) => !open && !save.isPending && onClose()

  if (clearing) {
    return (
      <DialogFrame open onOpenChange={close} title="Xoá lịch học">
        <div className="space-y-4">
          <p className="text-sm">
            Toàn bộ {schedule.sessions.length} buổi trên lịch sẽ bị xoá, kể cả các buổi đã dời, đã huỷ và lý do đã ghi. Không khôi phục được.
            Ngày bắt đầu và ngày kết thúc của khoá giữ nguyên, sửa được ở mục Ngày học.
          </p>
          <ErrorNote error={save.error} fallback="Không xoá được lịch. Thử lại." />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={save.isPending}
              onClick={() => {
                save.reset()
                setClearing(false)
              }}
            >
              Quay lại
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={save.isPending}
              onClick={() => save.mutate({ type: 'clear', classId }, { onSuccess: () => onDone('Đã xoá lịch học.') })}
            >
              {save.isPending ? 'Đang xoá…' : 'Xoá lịch'}
            </Button>
          </div>
        </div>
      </DialogFrame>
    )
  }

  const previewText = () => {
    if (asked === null) return 'Nhập số buổi và chọn thứ học để xem ngày dự kiến kết thúc.'
    if (preview.error) return preview.error.message
    if (preview.data === undefined || preview.isPlaceholderData) return 'Đang tính…'
    return `${preview.data.planned} buổi, dự kiến kết thúc ${formatDay(preview.data.ends_on)}`
  }

  return (
    <DialogFrame open onOpenChange={close} title={editing ? 'Sửa lịch học' : 'Đặt lịch học'}>
      <form onSubmit={submit} className="space-y-4">
        {editing && (
          <p className="text-muted-foreground text-sm">
            Chỉ đổi các buổi sắp tới còn nguyên. Buổi đã qua, đã dời, đã huỷ hoặc đã thêm giữ như cũ.
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="schedule-start">Ngày bắt đầu</Label>
            <Input
              id="schedule-start"
              type="date"
              required
              min={DAY_MIN}
              max={DAY_MAX}
              value={draft.startsOn}
              disabled={started || save.isPending}
              aria-describedby={started ? 'schedule-start-hint' : undefined}
              onChange={(e) => setDraft({ ...draft, startsOn: e.target.value })}
            />
            {started && (
              <p id="schedule-start-hint" className="text-muted-foreground text-xs">
                Khoá đã có buổi học qua nên không đổi được.
              </p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="schedule-planned">Số buổi dự kiến</Label>
            <Input
              id="schedule-planned"
              type="number"
              inputMode="numeric"
              required
              min={1}
              max={PLANNED_MAX}
              value={draft.planned}
              disabled={save.isPending}
              aria-describedby="schedule-planned-hint"
              onChange={(e) => setDraft({ ...draft, planned: e.target.value })}
            />
            <p id="schedule-planned-hint" className="text-muted-foreground text-xs">
              Một khoá thường có 36–40 buổi.
            </p>
          </div>
        </div>
        <div>
          <ScheduleWeekdayFields
            rows={draft.rows}
            disabled={save.isPending}
            onChange={(rows) => {
              setNoDay(false)
              setDraft({ ...draft, rows })
            }}
          />
          {noDay && (
            <p role="alert" className="text-destructive text-sm">
              Chọn ít nhất một thứ trong tuần.
            </p>
          )}
        </div>
        <p
          aria-live="polite"
          className={`bg-muted rounded-lg p-3 text-sm font-medium ${asked !== null && preview.error ? 'text-destructive' : ''}`}
        >
          {previewText()}
        </p>
        <ErrorNote error={save.error} fallback="Không lưu được lịch. Thử lại." />
        <div className="flex flex-wrap justify-end gap-2">
          {editing && (
            <Button
              type="button"
              variant="ghost"
              className="text-destructive mr-auto"
              disabled={save.isPending}
              onClick={() => {
                save.reset()
                setClearing(true)
              }}
            >
              Xoá lịch
            </Button>
          )}
          <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
            Huỷ
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? 'Đang lưu…' : 'Lưu'}
          </Button>
        </div>
      </form>
    </DialogFrame>
  )
}
