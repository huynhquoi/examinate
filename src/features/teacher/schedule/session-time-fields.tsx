import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { DAY_MAX, DAY_MIN, DURATION_MAX, DURATION_MIN } from './schedule-limits'

export type TimeDraft = { date: string; time: string; duration: string }

type Props = { draft: TimeDraft; disabled: boolean; onChange: (draft: TimeDraft) => void }

// The browser checks these through `required`, `min` and `max`; the server checks them again.
export function SessionTimeFields({ draft, disabled, onChange }: Props) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-4">
      <div className="col-span-2 space-y-1.5">
        <Label htmlFor="session-date">Ngày học</Label>
        <Input
          id="session-date"
          type="date"
          required
          min={DAY_MIN}
          max={DAY_MAX}
          value={draft.date}
          disabled={disabled}
          onChange={(e) => onChange({ ...draft, date: e.target.value })}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="session-time">Giờ bắt đầu</Label>
        <Input
          id="session-time"
          type="time"
          required
          value={draft.time}
          disabled={disabled}
          onChange={(e) => onChange({ ...draft, time: e.target.value })}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="session-duration">Số phút</Label>
        <Input
          id="session-duration"
          type="number"
          inputMode="numeric"
          required
          min={DURATION_MIN}
          max={DURATION_MAX}
          value={draft.duration}
          disabled={disabled}
          onChange={(e) => onChange({ ...draft, duration: e.target.value })}
        />
      </div>
    </div>
  )
}
