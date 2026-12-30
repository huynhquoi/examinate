import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { inPlayOrder, type AudioSegment } from '@/features/exam/audio/listening-timeline'
import { useAudioPreload } from '@/features/exam/audio/use-audio-preload'
import { useSequentialAudio, type PlaybackClock } from '@/features/exam/audio/use-sequential-audio'

export function useListeningPlayback(segments: AudioSegment[]) {
  const ordered = useMemo(() => inPlayOrder(segments), [segments])
  const firstPath = ordered[0]?.path ?? null
  const preload = useAudioPreload(firstPath)

  // Ref, not state, so start() and offsetAt() see the timestamp immediately without a re-render.
  const startedAtRef = useRef<number | null>(null)
  const [started, setStarted] = useState(false)
  const heldOffsetRef = useRef<number | null>(null)

  const clock = useMemo<PlaybackClock>(
    () => ({
      offsetAt: () => {
        if (heldOffsetRef.current !== null) return heldOffsetRef.current
        if (startedAtRef.current === null) return 0
        return (Date.now() - startedAtRef.current) / 1000
      },
      hold: (offset) => {
        heldOffsetRef.current = offset
      },
      runFrom: (offset) => {
        startedAtRef.current = Date.now() - offset * 1000
        heldOffsetRef.current = null
      },
    }),
    [],
  )

  const audio = useSequentialAudio(segments, clock)

  const start = useCallback(() => {
    if (startedAtRef.current !== null) return
    clock.runFrom(0)
    setStarted(true)
    // start() is the user gesture required by the browser autoplay policy.
    audio.start()
  }, [audio, clock])

  // Keep the last non-null group so the final questions stay visible after the tape ends.
  const [lastGroupId, setLastGroupId] = useState<string | null>(null)
  useEffect(() => {
    if (audio.currentGroupId !== null) setLastGroupId(audio.currentGroupId)
  }, [audio.currentGroupId])

  return {
    preload,
    started,
    start,
    resume: audio.resume,
    interrupted: audio.interrupted && !audio.finished,
    refs: audio.refs,
    currentPart: audio.currentPart,
    displayGroupId: audio.finished ? lastGroupId : audio.currentGroupId,
    finished: audio.finished,
    offsetAt: clock.offsetAt,
  }
}
