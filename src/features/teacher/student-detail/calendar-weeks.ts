import { ACTIVITIES, dayLabel } from '../overview/activity-series'

export type CalendarDay = { day: string; exam: number; study: number; dictation: number; vocab: number }

const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']
export const DAYS_PER_WEEK = 7

export const LEVELS = [
  { label: 'Không có việc nào', className: 'bg-muted' },
  { label: '1 việc', className: 'bg-primary-ink/30' },
  { label: '2 việc', className: 'bg-primary-ink/55' },
  { label: '3 đến 4 việc', className: 'bg-primary-ink/80' },
  { label: 'Từ 5 việc', className: 'bg-primary-ink' },
]

export const workOf = (day: CalendarDay) => ACTIVITIES.reduce((sum, { key }) => sum + day[key], 0)

export const levelOf = (work: number) => (work === 0 ? 0 : work === 1 ? 1 : work === 2 ? 2 : work <= 4 ? 3 : 4)

// The date text is read as UTC on purpose, so the viewer's time zone cannot shift the weekday.
export const weekdayLabel = (day: string) => WEEKDAYS[new Date(`${day}T00:00:00Z`).getUTCDay()]

export const cellLabel = (day: CalendarDay) => {
  const work = workOf(day)
  return `${dayLabel(day.day)}: ${work === 0 ? 'không có việc nào' : `${work} việc`}`
}

export const cellDetail = (day: CalendarDay) =>
  ACTIVITIES.filter(({ key }) => day[key] > 0)
    .map(({ key, label }) => `${label} ${day[key]}`)
    .join(' · ')

// One row per weekday, one column per week; the last day always lands in the bottom right cell.
export function calendarRows(days: CalendarDay[]): { day: CalendarDay; index: number }[][] {
  const rows: { day: CalendarDay; index: number }[][] = Array.from({ length: DAYS_PER_WEEK }, () => [])
  days.forEach((day, index) => rows[index % DAYS_PER_WEEK].push({ day, index }))
  return rows
}

// The month shows above the first week that starts in it.
export const monthLabels = (days: CalendarDay[]) =>
  days
    .filter((_, i) => i % DAYS_PER_WEEK === 0)
    .map(({ day }, i, starts) => (i === 0 || day.slice(5, 7) !== starts[i - 1].day.slice(5, 7) ? `T${Number(day.slice(5, 7))}` : ''))

export function nextIndex(key: string, index: number, count: number): number | null {
  const moves: Record<string, number> = {
    ArrowUp: index - 1,
    ArrowDown: index + 1,
    ArrowLeft: index - DAYS_PER_WEEK,
    ArrowRight: index + DAYS_PER_WEEK,
    Home: index % DAYS_PER_WEEK,
    End: count - DAYS_PER_WEEK + (index % DAYS_PER_WEEK),
  }
  const next = moves[key]
  if (next === undefined) return null
  return next < 0 || next >= count ? index : next
}
