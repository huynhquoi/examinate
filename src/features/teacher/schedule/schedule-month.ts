import { formatDay } from '../classes/class-dates'

export type ScheduleSlot = { weekday: number; starts_at: string; duration_minutes: number }

export type ScheduleSession = {
  id: string
  source: 'schedule' | 'added'
  status: 'scheduled' | 'cancelled'
  duration_minutes: number
  date: string
  time: string
  original_date: string | null
  original_time: string | null
  past: boolean
  moved: boolean
  marked: boolean
  reason: string | null
  note: string | null
  markable: boolean
  unmarked: boolean
  present: number
  absent: number
}

// The calendar over every class carries no reason, note or attendance figures.
export type SessionSummary = Omit<ScheduleSession, 'reason' | 'note' | 'markable' | 'unmarked' | 'present' | 'absent'>
export type CalendarSession = SessionSummary & { class_id: string }

export type ClassSchedule = {
  starts_on: string | null
  ends_on: string | null
  planned: number | null
  ended: boolean
  today: string
  slots: ScheduleSlot[]
  sessions: ScheduleSession[]
}

// Index 0 is ISO weekday 1 (Monday).
export const WEEKDAY_SHORT = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
export const WEEKDAY_LONG = ['Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy', 'Chủ nhật']
const DAYS_PER_WEEK = 7
const DAY_MS = 86_400_000

// Days are read as UTC on purpose, so the viewer's time zone cannot shift them.
const parse = (day: string) => new Date(`${day}T00:00:00Z`)
const toDay = (date: Date) => date.toISOString().slice(0, 10)

export const addDays = (day: string, count: number) => toDay(new Date(parse(day).getTime() + count * DAY_MS))
export const isoWeekday = (day: string) => parse(day).getUTCDay() || DAYS_PER_WEEK
export const dayTitle = (day: string) => `${WEEKDAY_LONG[isoWeekday(day) - 1]}, ${formatDay(day)}`

export const monthOf = (day: string) => day.slice(0, 7)

export function shiftMonth(month: string, count: number): string {
  const date = parse(`${month}-01`)
  date.setUTCMonth(date.getUTCMonth() + count)
  return monthOf(toDay(date))
}

export function monthLabel(month: string): string {
  const [year, number] = month.split('-')
  return `Tháng ${Number(number)}, ${year}`
}

// Full weeks from Monday to Sunday that cover the month.
export function monthGrid(month: string): string[][] {
  const first = `${month}-01`
  const last = addDays(`${shiftMonth(month, 1)}-01`, -1)
  const weeks: string[][] = []
  for (let monday = addDays(first, 1 - isoWeekday(first)); monday <= last; monday = addDays(monday, DAYS_PER_WEEK)) {
    weeks.push(Array.from({ length: DAYS_PER_WEEK }, (_, i) => addDays(monday, i)))
  }
  return weeks
}

// Same day number in another month, or that month's last day when it is shorter.
function sameDayIn(month: string, day: string): string {
  const last = addDays(`${shiftMonth(month, 1)}-01`, -1)
  const wanted = `${month}-${day.slice(8)}`
  return wanted > last ? last : wanted
}

export function nextDay(key: string, day: string): string | null {
  switch (key) {
    case 'ArrowLeft': return addDays(day, -1)
    case 'ArrowRight': return addDays(day, 1)
    case 'ArrowUp': return addDays(day, -DAYS_PER_WEEK)
    case 'ArrowDown': return addDays(day, DAYS_PER_WEEK)
    case 'Home': return addDays(day, 1 - isoWeekday(day))
    case 'End': return addDays(day, DAYS_PER_WEEK - isoWeekday(day))
    case 'PageUp': return sameDayIn(shiftMonth(monthOf(day), -1), day)
    case 'PageDown': return sameDayIn(shiftMonth(monthOf(day), 1), day)
    default: return null
  }
}

// Opens on today, or on the nearest end of the course when today is outside it.
export function initialDay({ today, sessions }: Pick<ClassSchedule, 'today' | 'sessions'>): string {
  if (sessions.length === 0) return today
  const days = sessions.map(({ date }) => date).sort()
  if (today < days[0]) return days[0]
  const last = days[days.length - 1]
  return today > last ? last : today
}

export function sessionsByDay<T extends { date: string; time: string }>(sessions: T[]): Map<string, T[]> {
  const byDay = new Map<string, T[]>()
  for (const session of [...sessions].sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))) {
    const list = byDay.get(session.date)
    if (list) list.push(session)
    else byDay.set(session.date, [session])
  }
  return byDay
}

export type SessionKind = 'cancelled' | 'moved' | 'added' | 'past' | 'upcoming'

export const KIND_LABELS: Record<SessionKind, string> = {
  cancelled: 'Đã huỷ',
  moved: 'Đã dời',
  added: 'Buổi thêm',
  past: 'Đã qua',
  upcoming: 'Sắp tới',
}

export function sessionKind(session: SessionSummary): SessionKind {
  if (session.status === 'cancelled') return 'cancelled'
  if (session.moved) return 'moved'
  if (session.source === 'added') return 'added'
  return session.past ? 'past' : 'upcoming'
}

export function sessionLabel(session: SessionSummary): string {
  const kind = sessionKind(session)
  const timing = kind === 'moved' || kind === 'added' ? [session.past ? KIND_LABELS.past : KIND_LABELS.upcoming] : []
  return [`${session.time}, ${session.duration_minutes} phút`, KIND_LABELS[kind], ...timing].join(', ')
}

export function sessionCounts(sessions: ScheduleSession[]) {
  const taught = sessions.filter(({ status }) => status === 'scheduled')
  const held = taught.filter(({ past }) => past).length
  return { held, remaining: taught.length - held }
}

export function slotsLabel(slots: ScheduleSlot[]): string {
  const groups = new Map<string, string[]>()
  for (const { weekday, starts_at, duration_minutes } of [...slots].sort((a, b) => a.weekday - b.weekday)) {
    const when = `lúc ${starts_at}, ${duration_minutes} phút`
    groups.set(when, [...(groups.get(when) ?? []), WEEKDAY_SHORT[weekday - 1]])
  }
  return [...groups].map(([when, days]) => `${days.join(', ')} ${when}`).join(' · ')
}
