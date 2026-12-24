import { useCallback, useEffect, useId, useRef, useState, type RefObject } from 'react'
import { markActive, pauseOthers, registerPlayer } from './active-player-registry'
import { usePlaybackRate, setPlaybackRate } from './playback-rate-store'
import { nextRate, SKIP_BACK_SECONDS, stepRate, type PlayerCommand } from './player-shortcuts'

export function useListeningPlayer(audioRef: RefObject<HTMLAudioElement | null>, src: string, durationHint?: number) {
  const id = useId()
  const rate = usePlaybackRate()
  const [playing, setPlaying] = useState(false)
  const [current, setCurrent] = useState(0)
  const [duration, setDuration] = useState(durationHint ?? 0)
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
      else setPlaybackRate(stepRate(rateRef.current, 1))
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

  // rAF while playing: timeupdate fires only ~4 times a second, too coarse for a smooth waveform.
  useEffect(() => {
    const el = audioRef.current
    if (!playing || !el) return
    let raf = 0
    const tick = () => {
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
    onEnded: () => setPlaying(false),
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
    rate,
    toggle: () => run('toggle'),
    cycleRate: () => {
      markActive(id)
      setPlaybackRate(nextRate(rateRef.current))
    },
    seek: (t: number) => {
      markActive(id)
      seek(t)
    },
    audioProps,
  }
}
