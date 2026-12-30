import { Input } from '@/components/ui/input'
import { DURATION_MAX, DURATION_MIN } from './schedule-limits'
import { WEEKDAY_LONG } from './schedule-month'

export type WeekdayDraft = { on: boolean; time: string; duration: string }

type Props = { rows: WeekdayDraft[]; disabled: boolean; onChange: (rows: WeekdayDraft[]) => void }

export function ScheduleWeekdayFields({ rows, disabled, onChange }: Props) {
  const update = (index: number, change: Partial<WeekdayDraft>) => {
    const next = { ...rows[index], ...change }
    // Days still off follow the last edit, so a class with one fixed hour types it once.
    onChange(rows.map((row, i) => (i === index ? next : row.on ? row : { ...row, time: next.time, duration: next.duration })))
  }

  return (
    <fieldset disabled={disabled} className="space-y-1">
      <legend className="mb-1.5 text-sm font-medium">Các buổi trong tuần</legend>
      {rows.map((row, i) => (
        <div key={WEEKDAY_LONG[i]} className="grid min-h-11 items-center sm:grid-cols-[6.5rem_minmax(0,1fr)] sm:gap-2">
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={row.on}
              onChange={(e) => update(i, { on: e.target.checked })}
              className="accent-primary size-4 shrink-0"
            />
            {WEEKDAY_LONG[i]}
          </label>
          {row.on && (
            <div className="flex min-w-0 items-center gap-2 pb-2 pl-6 sm:pb-0 sm:pl-0">
              <Input
                type="time"
                required
                aria-label={`Giờ bắt đầu ${WEEKDAY_LONG[i]}`}
                value={row.time}
                onChange={(e) => update(i, { time: e.target.value })}
                className="min-w-0 flex-1"
              />
              <Input
                type="number"
                inputMode="numeric"
                required
                min={DURATION_MIN}
                max={DURATION_MAX}
                aria-label={`Số phút ${WEEKDAY_LONG[i]}`}
                value={row.duration}
                onChange={(e) => update(i, { duration: e.target.value })}
                className="w-20 shrink-0"
              />
              <span aria-hidden className="text-muted-foreground text-sm">
                phút
              </span>
            </div>
          )}
        </div>
      ))}
    </fieldset>
  )
}
