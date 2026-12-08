import { useEffect, useRef, useState } from 'react'
import { mediaUrl } from '../exam-api'

const PRELOAD_TIMEOUT_MS = 15_000

export type PreloadState = {
  ready: boolean
  progress: number
  failed: boolean
}

export function useAudioPreload(path: string | null): PreloadState {
  const [state, setState] = useState<PreloadState>({ ready: false, progress: 0, failed: false })
  const elRef = useRef<HTMLAudioElement | null>(null)

  useEffect(() => {
    if (path === null) {
      setState({ ready: true, progress: 1, failed: false })
      return
    }

    const el = new Audio()
    elRef.current = el
    el.preload = 'auto'
    el.src = mediaUrl(path)

    const readProgress = () => {
      if (el.buffered.length === 0 || !Number.isFinite(el.duration) || el.duration === 0) return
      setState((s) => (s.ready ? s : { ...s, progress: Math.min(1, el.buffered.end(0) / el.duration) }))
    }

    const onReady = () => {
      clearTimeout(timeoutId)
      setState({ ready: true, progress: 1, failed: false })
    }

    const onError = () => {
      clearTimeout(timeoutId)
      setState({ ready: true, progress: 0, failed: true })
    }

    // Give up after a timeout so a stalled download never blocks the exam start.
    const timeoutId = setTimeout(onError, PRELOAD_TIMEOUT_MS)

    el.addEventListener('progress', readProgress)
    el.addEventListener('canplaythrough', onReady)
    el.addEventListener('error', onError)
    el.load()

    return () => {
      clearTimeout(timeoutId)
      el.removeEventListener('progress', readProgress)
      el.removeEventListener('canplaythrough', onReady)
      el.removeEventListener('error', onError)
      el.src = ''
      el.load()
      elRef.current = null
    }
  }, [path])

  return state
}
