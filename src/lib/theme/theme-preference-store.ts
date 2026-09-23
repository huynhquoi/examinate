/**
 * Store thuần cho lựa chọn dark/light.
 *
 * KHÔNG có key trong localStorage → theo `prefers-color-scheme` của OS, và tự đổi
 * khi OS đổi (nghe `matchMedia('change')`). Có key → key thắng, không quan tâm OS.
 *
 * Không còn màn nào cần "luôn sáng" cưỡng chế theo route (đường thi cũ đã gỡ) — mọi
 * route theo CÙNG một preference.
 *
 * KHÔNG import bất kỳ gì từ `src/features/exam/*` — giữ store này tách khỏi vùng đó
 * thay vì tái dùng `safeLocalStorage` ở `use-answer-store.ts`, chọn hướng ít khớp
 * nối hơn.
 */
import { useSyncExternalStore } from 'react'

export const THEME_STORAGE_KEY = 'examinate:theme'

export type ThemeMode = 'light' | 'dark'

/**
 * Lấy `localStorage` mà không nổ. `null` = không dùng được (chế độ riêng tư, quota
 * đầy, cookie bị chặn bằng policy — chính accessor `window.localStorage` có thể ném
 * `SecurityError`, không chỉ `getItem`/`setItem`).
 */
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
    // Quota đầy / private mode — bỏ qua, mode vẫn đổi trong RAM qua notify().
  }
}

function clearStoredPreference(): void {
  const storage = safeLocalStorage()
  if (!storage) return
  try {
    storage.removeItem(THEME_STORAGE_KEY)
  } catch {
    // ignore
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

/** Preference tường minh thắng OS; không có preference thì theo OS. */
export function resolveThemeMode(storedPreference: ThemeMode | null, prefersDark: boolean): ThemeMode {
  return storedPreference ?? (prefersDark ? 'dark' : 'light')
}

const listeners = new Set<() => void>()
let cachedSnapshot: ThemeMode = resolveThemeMode(readStoredPreference(), prefersDarkOS())

function computeSnapshot(): ThemeMode {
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

  // `storage` chỉ bắn ở TAB KHÁC. Tab hiện tại tự gọi notify() trong
  // setThemePreference()/clearThemePreference() — useSyncExternalStore cần cả hai
  // đường để đồng bộ cross-tab lẫn same-tab.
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

/** SSR không tồn tại trong app này, nhưng `useSyncExternalStore` đòi tham số này. */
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

/** Mode đã resolve (OS hoặc preference đã lưu) — CHƯA áp luật `isExamRoute`. */
export function useThemeMode(): ThemeMode {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
