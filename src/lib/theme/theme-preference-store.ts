import { useSyncExternalStore } from 'react'

export const THEME_STORAGE_KEY = 'examinate:theme'

// Dark mode is paused (toggle hidden, cream theme is light-only); keep in sync with public/theme-init.js.
export const DARK_MODE_ENABLED = false

export type ThemeMode = 'light' | 'dark'

function safeLocalStorage(): Storage | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function readStoredPreference(): ThemeMode | null {
  const storage = safeLocalStorage()
  if (!storage) return null
  try {
    const raw = storage.getItem(THEME_STORAGE_KEY)
    return raw === 'light' || raw === 'dark' ? raw : null
  } catch {
    return null
  }
}

function writeStoredPreference(mode: ThemeMode): void {
  const storage = safeLocalStorage()
  if (!storage) return
  try {
    storage.setItem(THEME_STORAGE_KEY, mode)
  } catch {
    // Quota full or private mode: theme still applies in memory.
  }
}

function clearStoredPreference(): void {
  const storage = safeLocalStorage()
  if (!storage) return
  try {
    storage.removeItem(THEME_STORAGE_KEY)
  } catch {
    // Ignore: nothing else to clean up.
  }
}

function prefersDarkOS(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches
  } catch {
    return false
  }
}

export function resolveThemeMode(storedPreference: ThemeMode | null, prefersDark: boolean): ThemeMode {
  return storedPreference ?? (prefersDark ? 'dark' : 'light')
}

const listeners = new Set<() => void>()
let cachedSnapshot: ThemeMode = computeSnapshot()

function computeSnapshot(): ThemeMode {
  if (!DARK_MODE_ENABLED) return 'light'
  return resolveThemeMode(readStoredPreference(), prefersDarkOS())
}

function notify(): void {
  cachedSnapshot = computeSnapshot()
  for (const listener of listeners) listener()
}

function subscribe(onStoreChange: () => void): () => void {
  listeners.add(onStoreChange)

  const media =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)')
      : null
  const onMediaChange = () => notify()
  media?.addEventListener('change', onMediaChange)

  const onStorage = (event: StorageEvent) => {
    if (event.key === THEME_STORAGE_KEY || event.key === null) notify()
  }
  window.addEventListener('storage', onStorage)

  return () => {
    listeners.delete(onStoreChange)
    media?.removeEventListener('change', onMediaChange)
    window.removeEventListener('storage', onStorage)
  }
}

function getSnapshot(): ThemeMode {
  return cachedSnapshot
}

function getServerSnapshot(): ThemeMode {
  return 'light'
}

export function setThemePreference(mode: ThemeMode): void {
  writeStoredPreference(mode)
  notify()
}

export function clearThemePreference(): void {
  clearStoredPreference()
  notify()
}

export function useThemeMode(): ThemeMode {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
