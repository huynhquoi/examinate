import { useEffect, useState, type RefObject } from 'react'
import { subscribeAudioPeaks } from './audio-peaks-loader'

// undefined = not loaded yet, null = could not be read. Downloads only while the player is near the viewport.
export function useAudioPeaks(src: string, target: RefObject<HTMLElement | null>): number[] | null | undefined {
  const [state, setState] = useState<{ src: string; peaks: number[] | null } | null>(null)

  useEffect(() => {
    const el = target.current
    if (!el) return
    let sub: ReturnType<typeof subscribeAudioPeaks> | null = null
    const stop = () => {
      sub?.unsubscribe()
      sub = null
    }
    const io = new IntersectionObserver(
      (entries) => {
        // Scrolled past before the peaks arrived: give up the slot instead of downloading for nobody.
        if (!entries[entries.length - 1]?.isIntersecting) return stop()
        if (sub) return
        const current = subscribeAudioPeaks(src)
        sub = current
        void current.peaks.then((peaks) => {
          if (sub !== current) return
          io.disconnect()
          setState({ src, peaks })
        })
      },
      { rootMargin: '200px' },
    )
    io.observe(el)
    return () => {
      io.disconnect()
      stop()
    }
  }, [src, target])

  return state?.src === src ? state.peaks : undefined
}
