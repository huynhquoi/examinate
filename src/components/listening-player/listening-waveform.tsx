import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { cn } from '@/lib/utils'
import { barHeights } from './audio-peaks'
import { formatClock } from './player-shortcuts'
import { useAudioPeaks } from './use-audio-peaks'

type Props = { src: string; current: number; duration: number; onSeek: (t: number) => void }

const BAR_PITCH_PX = 11
const MIN_BARS = 12
const MAX_BARS = 72
const KEY_STEP_SECONDS = 5
const FLAT_HEIGHT = 0.3

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

// Quiet stretches stay visible: a floor plus a gentle curve instead of linear amplitude.
const displayHeight = (h: number) => 0.16 + 0.84 * Math.pow(h, 0.8)

function useElementWidth(ref: React.RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return width
}

export function ListeningWaveform({ src, current, duration, onSeek }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)
  const peaks = useAudioPeaks(src, ref)
  const count = clamp(Math.floor(useElementWidth(ref) / BAR_PITCH_PX), MIN_BARS, MAX_BARS)
  const bars = useMemo(
    () => (peaks ? barHeights(peaks, count).map(displayHeight) : Array<number>(count).fill(FLAT_HEIGHT)),
    [peaks, count],
  )
  const ready = duration > 0
  const progress = ready ? clamp(current / duration, 0, 1) : 0

  const seekAt = (clientX: number) => {
    const el = ref.current
    if (!el || !ready) return
    const r = el.getBoundingClientRect()
    onSeek(clamp((clientX - r.left) / r.width, 0, 1) * duration)
  }

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!ready) return
    dragging.current = true
    e.currentTarget.setPointerCapture(e.pointerId)
    seekAt(e.clientX)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!ready) return
    const to =
      e.key === 'ArrowLeft' || e.key === 'ArrowDown'
        ? current - KEY_STEP_SECONDS
        : e.key === 'ArrowRight' || e.key === 'ArrowUp'
          ? current + KEY_STEP_SECONDS
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? duration
              : null
    if (to === null) return
    e.preventDefault()
    onSeek(clamp(to, 0, duration))
  }

  return (
    <div
      ref={ref}
      role="slider"
      tabIndex={ready ? 0 : -1}
      aria-label="Thanh tua audio"
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round(Math.min(current, duration))}
      aria-valuetext={`${formatClock(current)} trên ${formatClock(duration)}`}
      aria-disabled={!ready}
      aria-busy={peaks === undefined}
      onPointerDown={onPointerDown}
      onPointerMove={(e) => dragging.current && seekAt(e.clientX)}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}
      onKeyDown={onKeyDown}
      className={cn(
        'focus-visible:ring-ring/50 relative flex h-9 min-w-0 touch-pan-y items-center gap-1 rounded-md outline-none select-none focus-visible:ring-[3px]',
        ready ? 'cursor-pointer' : 'cursor-default',
      )}
    >
      {bars.map((h, i) => (
        <span
          key={i}
          aria-hidden
          className={cn(
            'min-w-0 flex-1 rounded-full transition-[height] duration-300',
            (i + 0.5) / bars.length <= progress ? 'bg-primary-ink' : 'bg-primary-ink/25',
            peaks === undefined && 'animate-pulse',
          )}
          style={{ height: `${Math.round(h * 100)}%` }}
        />
      ))}
      {ready && (
        <span
          aria-hidden
          className="bg-foreground pointer-events-none absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full"
          style={{ left: `${progress * 100}%` }}
        />
      )}
    </div>
  )
}
