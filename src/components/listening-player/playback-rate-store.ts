import { useSyncExternalStore } from 'react'
import { safeLocalStorage } from '@/features/exam/use-answer-store'
import { sanitizeRate, type PlaybackRate } from './player-shortcuts'

const KEY = 'examinate:playback-rate'
const listeners = new Set<() => void>()

function read(): PlaybackRate {
  try {
    return sanitizeRate(safeLocalStorage()?.getItem(KEY) ?? null)
  } catch {
    return 1
  }
}

let cached: PlaybackRate = read()

function notify(): void {
  cached = read()
  for (const listener of listeners) listener()
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange)
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) notify()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(onChange)
    window.removeEventListener('storage', onStorage)
  }
}

export function setPlaybackRate(rate: PlaybackRate): void {
  try {
    safeLocalStorage()?.setItem(KEY, String(rate))
  } catch {
    // Quota full or private mode: the rate still applies in memory until reload.
  }
  cached = rate
  for (const listener of listeners) listener()
}

export function usePlaybackRate(): PlaybackRate {
  return useSyncExternalStore(subscribe, () => cached, () => 1)
}
