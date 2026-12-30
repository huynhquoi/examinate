import { DAY_MAX, DAY_MIN, DEFAULT_DURATION, DEFAULT_TIME, DURATION_MAX, DURATION_MIN, PLANNED_MAX } from './schedule-limits'
import { WEEKDAY_LONG, type ClassSchedule } from './schedule-month'
import type { WeekdayDraft } from './schedule-weekday-fields'
import type { ScheduleInput } from './use-class-schedule'

export type ScheduleDraft = { startsOn: string; planned: string; rows: WeekdayDraft[] }

export function draftOf({ starts_on, today, planned, slots }: ClassSchedule): ScheduleDraft {
  const spare = { time: slots[0]?.starts_at ?? DEFAULT_TIME, duration: String(slots[0]?.duration_minutes ?? DEFAULT_DURATION) }
  return {
    startsOn: starts_on ?? today,
    planned: planned === null ? '' : String(planned),
    rows: WEEKDAY_LONG.map((_, i) => {
      const slot = slots.find((s) => s.weekday === i + 1)
      return slot ? { on: true, time: slot.starts_at, duration: String(slot.duration_minutes) } : { on: false, ...spare }
    }),
  }
}

const within = (value: number, min: number, max: number) => Number.isInteger(value) && value >= min && value <= max

// Null while the form is incomplete, so nothing half-typed is sent for a preview.
export function inputOf({ startsOn, planned, rows }: ScheduleDraft): ScheduleInput | null {
  const slots = rows.flatMap((row, i) =>
    row.on ? [{ weekday: i + 1, starts_at: row.time, duration_minutes: Number(row.duration) }] : [],
  )
  const count = Number(planned)
  const complete =
    startsOn >= DAY_MIN && startsOn <= DAY_MAX && within(count, 1, PLANNED_MAX) && slots.length > 0 &&
    slots.every((s) => s.starts_at !== '' && within(s.duration_minutes, DURATION_MIN, DURATION_MAX))
  return complete ? { startsOn, planned: count, slots } : null
}
