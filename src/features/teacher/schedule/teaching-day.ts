import type { CalendarSession } from './schedule-month'

// Vietnam is UTC+7 with no DST, so a fixed offset is exact on any device.
const VN_OFFSET_MS = 7 * 3_600_000
const MINUTE_MS = 60_000

export const vnToday = (now: number) => new Date(now + VN_OFFSET_MS).toISOString().slice(0, 10)

const startOf = ({ date, time }: Pick<CalendarSession, 'date' | 'time'>) => Date.parse(`${date}T${time}:00+07:00`)

export function timeRange(session: Pick<CalendarSession, 'date' | 'time' | 'duration_minutes'>): string {
  const end = startOf(session) + session.duration_minutes * MINUTE_MS
  return `${session.time}–${new Date(end + VN_OFFSET_MS).toISOString().slice(11, 16)}`
}

export type SessionPhase = 'cancelled' | 'upcoming' | 'ongoing' | 'past'

export const PHASE_LABELS: Record<SessionPhase, string> = {
  cancelled: 'Đã huỷ',
  upcoming: 'Sắp tới',
  ongoing: 'Đang dạy',
  past: 'Đã qua',
}

export function sessionPhase(session: Pick<CalendarSession, 'date' | 'time' | 'duration_minutes' | 'status'>, now: number): SessionPhase {
  if (session.status === 'cancelled') return 'cancelled'
  const start = startOf(session)
  if (now < start) return 'upcoming'
  return now < start + session.duration_minutes * MINUTE_MS ? 'ongoing' : 'past'
}

// Cancelled sessions stay in the list but never count as teaching.
export function teachingLabel(sessions: Pick<CalendarSession, 'class_id' | 'status'>[]): string | null {
  const taught = sessions.filter(({ status }) => status === 'scheduled')
  if (taught.length === 0) return null
  return `${new Set(taught.map(({ class_id }) => class_id)).size} lớp · ${taught.length} buổi`
}
