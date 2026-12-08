import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { inPlayOrder, type AudioSegment } from '@/features/exam/audio/listening-timeline'
import { useAudioPreload } from '@/features/exam/audio/use-audio-preload'
import { useSequentialAudio } from '@/features/exam/audio/use-sequential-audio'

export function useListeningPlayback(segments: AudioSegment[]) {
  const ordered = useMemo(() => inPlayOrder(segments), [segments])
  const firstPath = ordered[0]?.path ?? null
  const preload = useAudioPreload(firstPath)

  // Ref, not state, so start() and offsetAt() see the timestamp immediately without a re-render.
  const startedAtRef = useRef<number | null>(null)
  const [started, setStarted] = useState(false)
  const [startError, setStartError] = useState(false)

  const offsetAt = useCallback(() => {
    if (startedAtRef.current === null) return 0
    return (Date.now() - startedAtRef.current) / 1000
  }, [])

  const audio = useSequentialAudio(segments, offsetAt)

  const start = useCallback(() => {
    if (startedAtRef.current !== null) return
    startedAtRef.current = Date.now()
    setStarted(true)
    setStartError(false)
    // start() is the user gesture required by the browser autoplay policy.
    void audio.start().catch(() => setStartError(true))
  }, [audio])

  const retry = useCallback(() => {
    if (startedAtRef.current === null) return
    void audio
      .start()
      .then(() => setStartError(false))
      .catch(() => setStartError(true))
  }, [audio])

  // Keep the last non-null group so the final questions stay visible after the tape ends.
  const [lastGroupId, setLastGroupId] = useState<string | null>(null)
  useEffect(() => {
    if (audio.currentGroupId !== null) setLastGroupId(audio.currentGroupId)
  }, [audio.currentGroupId])

  return {
    preload,
    started,
    start,
    retry,
    startError,
    refs: audio.refs,
    currentPart: audio.currentPart,
    displayGroupId: audio.finished ? lastGroupId : audio.currentGroupId,
    finished: audio.finished,
    offsetAt,
  }
}
