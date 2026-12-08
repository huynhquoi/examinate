import { useCallback, useEffect, useRef, useState } from 'react'
import { mediaUrl } from '../exam-api'
import { inPlayOrder, positionAt, totalDuration, type AudioSegment } from './listening-timeline'

// Drift allowed between the client clock and the audio element before forcing a re-seek.
const SEEK_TOLERANCE_SECONDS = 1.5

export type SequentialAudioApi = {
  currentPart: number | null
  currentGroupId: string | null
  finished: boolean
  refs: [React.RefObject<HTMLAudioElement>, React.RefObject<HTMLAudioElement>]
  start: () => Promise<void>
}

export function useSequentialAudio(
  segments: AudioSegment[],
  offsetAt: () => number,
): SequentialAudioApi {
  const ordered = inPlayOrder(segments)
  const total = totalDuration(ordered)

  const a = useRef<HTMLAudioElement>(null)
  const b = useRef<HTMLAudioElement>(null)
  const activeRef = useRef<0 | 1>(0)
  const [current, setCurrent] = useState<{ part: number; groupId: string } | null>(null)
  const [finished, setFinished] = useState(false)

  const offsetRef = useRef(offsetAt)
  offsetRef.current = offsetAt

  const elements = useCallback(
    () => [a.current, b.current] as const,
    [],
  )

  const load = useCallback(
    (slot: 0 | 1, index: number, offsetInSegment: number) => {
      const el = elements()[slot]
      const segment = ordered[index]
      if (!el || !segment) return
      const src = mediaUrl(segment.path)
      const changed = el.src !== src
      if (changed) el.src = src

      if (offsetInSegment <= 0) return
      if (el.readyState >= 1) {
        el.currentTime = offsetInSegment
      } else {
        el.addEventListener(
          'loadedmetadata',
          () => {
            el.currentTime = offsetInSegment
          },
          { once: true },
        )
      }
    },
    [elements, ordered],
  )

  const preloadNext = useCallback(
    (index: number) => {
      const next = index + 1
      if (next >= ordered.length) return
      const idle: 0 | 1 = activeRef.current === 0 ? 1 : 0
      load(idle, next, 0)
    },
    [load, ordered.length],
  )

  const start = useCallback(async () => {
    const pos = positionAt(ordered, offsetRef.current())
    if (pos === null) {
      setFinished(true)
      return
    }
    activeRef.current = 0
    load(0, pos.index, pos.offsetInSegment)
    setCurrent({ part: ordered[pos.index].part, groupId: ordered[pos.index].groupId })
    preloadNext(pos.index)
    // Must run inside the user's Start click to satisfy the browser autoplay policy.
    await elements()[0]?.play()
  }, [elements, load, ordered, preloadNext])

  useEffect(() => {
    const [ea, eb] = elements()
    if (!ea || !eb) return

    const onEnded = () => {
      const pos = positionAt(ordered, offsetRef.current())
      if (pos === null) {
        setFinished(true)
        setCurrent(null)
        return
      }
      const nextSlot: 0 | 1 = activeRef.current === 0 ? 1 : 0
      activeRef.current = nextSlot
      load(nextSlot, pos.index, pos.offsetInSegment)
      setCurrent({ part: ordered[pos.index].part, groupId: ordered[pos.index].groupId })
      preloadNext(pos.index)
      void elements()[nextSlot]?.play()
    }

    ea.addEventListener('ended', onEnded)
    eb.addEventListener('ended', onEnded)
    return () => {
      ea.removeEventListener('ended', onEnded)
      eb.removeEventListener('ended', onEnded)
    }
  }, [elements, load, ordered, preloadNext])

  useEffect(() => {
    if (current === null || finished) return

    const id = window.setInterval(() => {
      const pos = positionAt(ordered, offsetRef.current())
      if (pos === null) return
      const el = elements()[activeRef.current]
      if (!el || el.paused) return
      if (ordered[pos.index].groupId !== current.groupId) return
      if (Math.abs(el.currentTime - pos.offsetInSegment) > SEEK_TOLERANCE_SECONDS) {
        el.currentTime = pos.offsetInSegment
      }
    }, 1000)

    return () => window.clearInterval(id)
  }, [current, elements, finished, ordered])

  useEffect(() => {
    if (total > 0 && offsetRef.current() >= total) setFinished(true)
  }, [total])

  return {
    currentPart: current?.part ?? null,
    currentGroupId: current?.groupId ?? null,
    finished,
    refs: [a, b],
    start,
  }
}
