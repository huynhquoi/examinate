import { useCallback, useEffect, useId, useRef, useState, type RefObject } from 'react'
import { markActive, pauseOthers, registerPlayer } from './active-player-registry'
import { usePlaybackRate, setPlaybackRate } from './playback-rate-store'
import {
  crossedLoopEnd,
  SKIP_BACK_SECONDS,
  setLoopPoint,
  stepRate,
  type Loop,
  type PlayerCommand,
} from './player-shortcuts'

const NO_LOOP: Loop = { a: null, b: null }

export function useListeningPlayer(audioRef: RefObject<HTMLAudioElement | null>, src: string, durationHint?: number) {
  const id = useId()
  const rate = usePlaybackRate()
  const [playing, setPlaying] = useState(false)
  const [current, setCurrent] = useState(0)
  const [duration, setDuration] = useState(durationHint ?? 0)
  const [loop, setLoop] = useState<Loop>(NO_LOOP)
  const loopRef = useRef(loop)
  loopRef.current = loop
  const rateRef = useRef(rate)
  rateRef.current = rate

  const applyRate = useCallback(() => {
    const el = audioRef.current
    if (!el) return
    // A new src resets playbackRate in browsers, so set both every time.
    el.defaultPlaybackRate = rateRef.current
    el.playbackRate = rateRef.current
  }, [audioRef])

  useEffect(applyRate, [rate, applyRate])

  // Reset on a new file (never re-sign or swap src ourselves: CLAUDE.md §6).
  useEffect(() => {
    setLoop(NO_LOOP)
    setCurrent(0)
    setPlaying(false)
    setDuration(durationHint ?? 0)
  }, [src, durationHint])

  const toggle = useCallback(() => {
    const el = audioRef.current
    if (!el) return
    if (el.paused) void el.play().catch(() => setPlaying(false))
    else el.pause()
  }, [audioRef])

  const seek = useCallback(
    (t: number) => {
      const el = audioRef.current
      if (!el) return
      el.currentTime = t
      setCurrent(t)
    },
    [audioRef],
  )

  const run = useCallback(
    (cmd: PlayerCommand) => {
      const el = audioRef.current
      if (!el) return
      markActive(id)
      if (cmd === 'toggle') toggle()
      else if (cmd === 'back') seek(Math.max(0, el.currentTime - SKIP_BACK_SECONDS))
      else if (cmd === 'slower') setPlaybackRate(stepRate(rateRef.current, -1))
      else if (cmd === 'faster') setPlaybackRate(stepRate(rateRef.current, 1))
      else if (cmd === 'setA') setLoop((l) => setLoopPoint(l, 'a', el.currentTime))
      else if (cmd === 'setB') setLoop((l) => setLoopPoint(l, 'b', el.currentTime))
      else setLoop(NO_LOOP)
    },
    [audioRef, id, toggle, seek],
  )

  const runRef = useRef(run)
  runRef.current = run
  useEffect(
    () =>
      registerPlayer(id, {
        run: (cmd) => runRef.current(cmd),
        pause: () => audioRef.current?.pause(),
      }),
    [id, audioRef],
  )

  // rAF while playing: timeupdate is too coarse for a tight A-B loop.
  useEffect(() => {
    const el = audioRef.current
    if (!playing || !el) return
    let raf = 0
    let prev = el.currentTime
    const tick = () => {
      const t = el.currentTime
      if (crossedLoopEnd(prev, t, loopRef.current)) {
        el.currentTime = loopRef.current.a ?? 0
        prev = el.currentTime
      } else prev = t
      setCurrent(el.currentTime)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, audioRef])

  const audioProps = {
    onPlay: () => {
      setPlaying(true)
      markActive(id)
      pauseOthers(id)
    },
    onPause: () => setPlaying(false),
    onEnded: () => {
      const a = loopRef.current
      const el = audioRef.current
      if (el && a.a !== null && a.b !== null) {
        el.currentTime = a.a
        void el.play().catch(() => setPlaying(false))
      } else setPlaying(false)
    },
    onLoadedMetadata: () => {
      applyRate()
      const d = audioRef.current?.duration
      if (d !== undefined && Number.isFinite(d)) setDuration(d)
    },
    onSeeked: () => setCurrent(audioRef.current?.currentTime ?? 0),
    onTimeUpdate: () => {
      if (!playing) setCurrent(audioRef.current?.currentTime ?? 0)
    },
  }

  return {
    playing,
    current,
    duration,
    loop,
    rate,
    toggle: () => run('toggle'),
    back: () => run('back'),
    setRate: (r: Parameters<typeof setPlaybackRate>[0]) => {
      markActive(id)
      setPlaybackRate(r)
    },
    setA: () => run('setA'),
    setB: () => run('setB'),
    clearLoop: () => run('clearLoop'),
    seek: (t: number) => {
      markActive(id)
      seek(t)
    },
    audioProps,
  }
}
