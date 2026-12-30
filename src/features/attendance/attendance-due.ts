export type DueSession = {
  id: string
  class_id: string
  class_name: string
  starts_at: string
  ends_at: string
  date: string
  time: string
  duration_minutes: number
}

// Session id → server time (ms) until which the reminder stays quiet.
export type Snoozes = Record<string, number>

export const SNOOZE_MS = 10 * 60_000

export const snoozeKey = (userId: string) => `attendance-snooze:${userId}`

const isRunning = ({ starts_at, ends_at }: DueSession, now: number) => Date.parse(starts_at) <= now && now < Date.parse(ends_at)

export function parseSnoozes(raw: string | null, now: number): Snoozes {
  try {
    const value: unknown = JSON.parse(raw ?? '{}')
    if (typeof value !== 'object' || value === null) return {}
    // A time further away than one snooze cannot be real, and would hide the reminder for good.
    return Object.fromEntries(
      Object.entries(value).filter(([, until]) => typeof until === 'number' && until > now && until <= now + SNOOZE_MS),
    )
  } catch {
    return {}
  }
}

export function currentDue(sessions: DueSession[], snoozes: Snoozes, now: number): DueSession | null {
  return (
    sessions
      .filter((session) => isRunning(session, now) && !(snoozes[session.id] > now))
      .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at) || a.class_name.localeCompare(b.class_name, 'vi'))[0] ?? null
  )
}

// Time until a session starts or a snooze ends, whichever comes first.
export function nextWait(sessions: DueSession[], snoozes: Snoozes, now: number): number | null {
  const moments = sessions.flatMap((session) => {
    const at = Math.max(Date.parse(session.starts_at), snoozes[session.id] ?? 0)
    return at > now && at < Date.parse(session.ends_at) ? [at] : []
  })
  return moments.length === 0 ? null : Math.min(...moments) - now
}

// Pages that hold unsaved answers, some of them with audio running.
export const isAnsweringPath = (pathname: string) =>
  /^\/practice\/[^/]+\/do\/?$/.test(pathname) || /^\/dictation\/(?!history\/)[^/]+\/[^/]+\/?$/.test(pathname)
