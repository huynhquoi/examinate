import { useCallback, useEffect, useRef, useState } from 'react'
import { mediaUrl } from '../exam-api'
import {
  inPlayOrder,
  positionAfterEnded,
  positionAt,
  segmentStart,
  totalDuration,
  type AudioSegment,
} from './listening-timeline'

// Drift allowed between the client clock and the audio element before forcing a re-seek.
const SEEK_TOLERANCE_SECONDS = 1.5

export type PlaybackClock = {
  offsetAt: () => number
  hold: (offset: number) => void
  runFrom: (offset: number) => void
}

export type SequentialAudioApi = {
  currentPart: number | null
  currentGroupId: string | null
  finished: boolean
  interrupted: boolean
  refs: [React.RefObject<HTMLAudioElement>, React.RefObject<HTMLAudioElement>]
  start: () => void
  resume: () => void
}

export function useSequentialAudio(
  segments: AudioSegment[],
  clock: PlaybackClock,
): SequentialAudioApi {
  const ordered = inPlayOrder(segments)
  const total = totalDuration(ordered)

  const a = useRef<HTMLAudioElement>(null)
  const b = useRef<HTMLAudioElement>(null)
  const activeRef = useRef<0 | 1>(0)
  const [current, setCurrent] = useState<{ part: number; groupId: string } | null>(null)
  const [finished, setFinished] = useState(false)
  const indexRef = useRef(0)
  // Ref for the event handlers, state for the UI.
  const interruptedRef = useRef(false)
  const [interrupted, setInterrupted] = useState(false)

  const { offsetAt, hold, runFrom } = clock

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

  // The clock stops with the tape, otherwise the student loses audio or is moved on to Reading.
  const interrupt = useCallback(() => {
    if (interruptedRef.current) return
    interruptedRef.current = true
    const el = elements()[activeRef.current]
    hold(segmentStart(ordered, indexRef.current) + (el?.currentTime ?? 0))
    setInterrupted(true)
  }, [elements, hold, ordered])

  const play = useCallback(
    (slot: 0 | 1) => {
      const el = elements()[slot]
      el?.play().catch(() => {
        if (el.isConnected && activeRef.current === slot) interrupt()
      })
    },
    [elements, interrupt],
  )

  const start = useCallback(() => {
    const pos = positionAt(ordered, offsetAt())
    if (pos === null) {
      setFinished(true)
      return
    }
    activeRef.current = 0
    indexRef.current = pos.index
    load(0, pos.index, pos.offsetInSegment)
    setCurrent({ part: ordered[pos.index].part, groupId: ordered[pos.index].groupId })
    preloadNext(pos.index)
    // Must run inside the user's Start click to satisfy the browser autoplay policy.
    play(0)
  }, [load, offsetAt, ordered, play, preloadNext])

  const resume = useCallback(() => {
    const slot = activeRef.current
    const el = elements()[slot]
    if (!el || !interruptedRef.current) return
    if (el.error) {
      // A failed element stays failed until it is reloaded, and reloading resets its position.
      el.load()
      load(slot, indexRef.current, offsetAt() - segmentStart(ordered, indexRef.current))
    }
    play(slot)
  }, [elements, load, offsetAt, ordered, play])

  useEffect(() => {
    const [ea, eb] = elements()
    if (!ea || !eb) return

    const onEnded = () => {
      const pos = positionAfterEnded(ordered, indexRef.current, offsetAt())
      if (pos === null) {
        setFinished(true)
        setCurrent(null)
        return
      }
      const nextSlot: 0 | 1 = activeRef.current === 0 ? 1 : 0
      activeRef.current = nextSlot
      indexRef.current = pos.index
      runFrom(segmentStart(ordered, pos.index) + pos.offsetInSegment)
      load(nextSlot, pos.index, pos.offsetInSegment)
      setCurrent({ part: ordered[pos.index].part, groupId: ordered[pos.index].groupId })
      preloadNext(pos.index)
      play(nextSlot)
    }

    const isActive = (event: Event) => event.currentTarget === elements()[activeRef.current]

    // Fires for calls, unplugged headphones and media keys, but also at the natural end of a file and on unmount.
    const onPause = (event: Event) => {
      const el = event.currentTarget as HTMLAudioElement
      if (isActive(event) && !el.ended && el.isConnected) interrupt()
    }

    const onError = (event: Event) => {
      if (isActive(event)) interrupt()
    }

    const onPlaying = (event: Event) => {
      if (!isActive(event) || !interruptedRef.current) return
      const el = event.currentTarget as HTMLAudioElement
      interruptedRef.current = false
      // The held offset wins, or a seek from the OS media controls while paused would replay the tape.
      const held = offsetAt() - segmentStart(ordered, indexRef.current)
      if (Math.abs(el.currentTime - held) > SEEK_TOLERANCE_SECONDS) el.currentTime = held
      runFrom(offsetAt())
      setInterrupted(false)
    }

    const listeners = { ended: onEnded, pause: onPause, error: onError, playing: onPlaying }
    for (const el of [ea, eb]) {
      for (const [name, fn] of Object.entries(listeners)) el.addEventListener(name, fn)
    }
    return () => {
      for (const el of [ea, eb]) {
        for (const [name, fn] of Object.entries(listeners)) el.removeEventListener(name, fn)
      }
    }
  }, [elements, interrupt, load, offsetAt, ordered, play, preloadNext, runFrom])

  useEffect(() => {
    if (current === null || finished) return

    const id = window.setInterval(() => {
      if (interruptedRef.current) return
      const pos = positionAt(ordered, offsetAt())
      if (pos === null) return
      const el = elements()[activeRef.current]
      if (!el || el.paused) return
      if (ordered[pos.index].groupId !== current.groupId) return
      if (Math.abs(el.currentTime - pos.offsetInSegment) > SEEK_TOLERANCE_SECONDS) {
        el.currentTime = pos.offsetInSegment
      }
    }, 1000)

    return () => window.clearInterval(id)
  }, [current, elements, finished, offsetAt, ordered])

  useEffect(() => {
    if (total > 0 && offsetAt() >= total) setFinished(true)
  }, [offsetAt, total])

  return {
    currentPart: current?.part ?? null,
    currentGroupId: current?.groupId ?? null,
    finished,
    interrupted,
    refs: [a, b],
    start,
    resume,
  }
}
