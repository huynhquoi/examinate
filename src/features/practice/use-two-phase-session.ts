import { useCallback, useEffect, useRef, useState } from 'react'
import { useSessionUserId } from '@/features/auth/use-session'
import type { useListeningPlayback } from './use-listening-playback'

type Phase = 'listening' | 'reading'

// Fires once at zero. While signed out it waits, then fires again after the login, because that submit could not succeed.
export function useTimeUp(remaining: number | null, onTimeUp: () => void) {
  const signedIn = useSessionUserId() !== null
  const firedRef = useRef(false)
  useEffect(() => {
    if (!signedIn) {
      firedRef.current = false
      return
    }
    if (remaining === null || remaining > 0 || firedRef.current) return
    firedRef.current = true
    onTimeUp()
  }, [remaining, onTimeUp, signedIn])
}

export function useTwoPhaseSession(
  listeningCeilingSeconds: number,
  readingLimitSeconds: number | null,
  totalLimitSeconds: number | null,
  hasAudioSegments: boolean,
  listening: ReturnType<typeof useListeningPlayback>,
  onTimeUp: () => void,
) {
  const [phase, setPhase] = useState<Phase>(hasAudioSegments ? 'listening' : 'reading')

  const goToReading = useCallback(() => setPhase('reading'), [])

  useEffect(() => {
    if (phase !== 'listening' || !listening.started) return
    const id = window.setInterval(() => {
      const timedOut = listening.offsetAt() >= listeningCeilingSeconds
      if (listening.finished || timedOut) goToReading()
    }, 1000)
    return () => window.clearInterval(id)
  }, [phase, listening.started, listening.finished, listening.offsetAt, listeningCeilingSeconds, goToReading])

  // Full test: caller passes seconds left at mount (server elapsed already subtracted), so F5 cannot reset it.
  const totalAnchorRef = useRef(Date.now())
  const [totalRemaining, setTotalRemaining] = useState<number | null>(
    totalLimitSeconds === null ? null : Math.max(0, totalLimitSeconds),
  )
  useEffect(() => {
    if (totalLimitSeconds === null) return
    const id = window.setInterval(() => {
      // Derive from Date.now() instead of counting ticks; background tabs throttle setInterval.
      const elapsed = Math.floor((Date.now() - totalAnchorRef.current) / 1000)
      setTotalRemaining(Math.max(0, totalLimitSeconds - elapsed))
    }, 1000)
    return () => window.clearInterval(id)
  }, [totalLimitSeconds])

  const readingStartRef = useRef<number | null>(null)
  const [readingElapsed, setReadingElapsed] = useState(0)

  useEffect(() => {
    if (totalLimitSeconds !== null) return
    if (phase === 'reading' && readingStartRef.current === null) {
      readingStartRef.current = Date.now()
      setReadingElapsed(0)
    }
  }, [phase, totalLimitSeconds])

  useEffect(() => {
    if (totalLimitSeconds !== null || phase !== 'reading') return
    const id = window.setInterval(() => {
      if (readingStartRef.current !== null) {
        setReadingElapsed(Math.floor((Date.now() - readingStartRef.current) / 1000))
      }
    }, 1000)
    return () => window.clearInterval(id)
  }, [phase, totalLimitSeconds])

  const readingOnlyRemaining =
    totalLimitSeconds === null && phase === 'reading' && readingLimitSeconds !== null
      ? Math.max(0, readingLimitSeconds - readingElapsed)
      : null

  const remaining = totalLimitSeconds !== null ? totalRemaining : readingOnlyRemaining

  useTimeUp(remaining, onTimeUp)

  return { phase, remaining }
}
