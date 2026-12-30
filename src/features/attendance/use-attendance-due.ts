import { useCallback, useEffect, useRef, useState } from 'react'
import { ATTENDANCE_CHANGED, loadDue } from './attendance-api'
import { currentDue, isAnsweringPath, nextWait, parseSnoozes, SNOOZE_MS, snoozeKey, type DueSession } from './attendance-due'

const REFRESH_MS = 5 * 60_000
const BUSY_POLL_MS = 2_500
const RETRY_MS = 30_000
// A field that only holds the focus must not hold the reminder back forever.
const TYPING_MS = 30_000

function readSnoozes(userId: string, now: number) {
  try {
    return parseSnoozes(localStorage.getItem(snoozeKey(userId)), now)
  } catch {
    return {}
  }
}

// The caller remounts this per account (key), so nothing carries over to the next one.
export function useAttendanceDue(userId: string) {
  const [active, setActive] = useState<DueSession | null>(null)
  const showing = useRef<string | null>(null)
  // The form sets this while it holds something the user would lose.
  const holding = useRef(false)
  const check = useRef<() => void>(() => undefined)
  // Session ids and "until" times when the browser refuses to store them.
  const memory = useRef<Record<string, number>>({})
  const offset = useRef(0)

  useEffect(() => {
    let sessions: DueSession[] = []
    let timer: number | undefined
    let typedAt = -Infinity
    let version = 0
    let stopped = false

    const serverNow = () => Date.now() + offset.current
    const due = () => currentDue(sessions, { ...memory.current, ...readSnoozes(userId, serverNow()) }, serverNow())
    const isRunningNow = (id: string) => currentDue(sessions.filter((session) => session.id === id), {}, serverNow()) !== null
    const isBusy = () =>
      isAnsweringPath(window.location.pathname) ||
      document.querySelector('[role=dialog],[role=alertdialog]') !== null ||
      Date.now() - typedAt < TYPING_MS

    const refresh = async () => {
      const mine = ++version
      const data = await loadDue()
      if (stopped || mine !== version || data === null) return false
      sessions = data.sessions
      offset.current = Date.parse(data.now) - Date.now()
      return true
    }

    const later = (ms: number, run: () => Promise<void> = tick) => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => void run(), ms)
    }

    const tick = async (): Promise<void> => {
      window.clearTimeout(timer)
      if (stopped || showing.current !== null || document.visibilityState !== 'visible') return
      if (due() === null) {
        const wait = nextWait(sessions, { ...memory.current, ...readSnoozes(userId, serverNow()) }, serverNow())
        if (wait !== null) later(wait)
        return
      }
      if (isBusy()) return later(BUSY_POLL_MS)
      // Marked in another tab, moved or cancelled since the last answer: ask again right before showing.
      if (!(await refresh())) return later(RETRY_MS)
      const next = due()
      if (next === null || isBusy() || showing.current !== null) return later(BUSY_POLL_MS)
      showing.current = next.id
      setActive(next)
    }

    const update = async (): Promise<void> => {
      if (document.visibilityState !== 'visible') return
      const fresh = await refresh()
      if (stopped) return
      if (!fresh) return later(RETRY_MS, update)
      // Marked elsewhere, moved, cancelled or over: step aside so the next class can show.
      if (showing.current !== null && !holding.current && !isRunningNow(showing.current)) {
        showing.current = null
        setActive(null)
      }
      void tick()
    }
    const onTyped = () => {
      typedAt = Date.now()
    }

    check.current = () => void tick()
    void update()
    const interval = window.setInterval(() => void update(), REFRESH_MS)
    const onChange = () => void update()
    document.addEventListener('visibilitychange', onChange)
    document.addEventListener('input', onTyped, true)
    window.addEventListener(ATTENDANCE_CHANGED, onChange)
    return () => {
      stopped = true
      window.clearTimeout(timer)
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', onChange)
      document.removeEventListener('input', onTyped, true)
      window.removeEventListener(ATTENDANCE_CHANGED, onChange)
    }
  }, [userId])

  const close = useCallback(() => {
    showing.current = null
    setActive(null)
    check.current()
  }, [])

  const snooze = useCallback(
    (sessionId: string) => {
      const now = Date.now() + offset.current
      memory.current = { ...memory.current, [sessionId]: now + SNOOZE_MS }
      try {
        localStorage.setItem(snoozeKey(userId), JSON.stringify({ ...readSnoozes(userId, now), [sessionId]: now + SNOOZE_MS }))
      } catch {
        // Private mode: the in-memory copy still holds until the page is reloaded.
      }
      close()
    },
    [userId, close],
  )

  return { active, snooze, close, holding }
}
