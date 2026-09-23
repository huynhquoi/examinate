/**
 * Store thuần cho lựa chọn dark/light — phase 02 (dark/light mode).
 *
 * KHÔNG có key trong localStorage → theo `prefers-color-scheme` của OS, và tự đổi
 * khi OS đổi (nghe `matchMedia('change')`). Có key → key thắng, không quan tâm OS.
 *
 * `/t/:token` (làm bài) và `/j/:slug` (link lớp) LUÔN sáng — Q4 trong plan.md, chốt
 * 2026-09-23. `isExamRoute()` ở đây PHẢI khớp NGUYÊN VĂN với luật trong
 * `public/theme-init.js` (file đó không qua bundler, không import được từ đây) — guard
 * `scripts/verify-dark-mode-isolation.ts` (phép kiểm c) kiểm cả hai nơi chứa cùng
 * chuỗi key + cùng tiền tố route.
 *
 * KHÔNG import bất kỳ gì từ `src/features/exam/*` — theo yêu cầu implement task, giữ
 * store này tách khỏi vùng exam thay vì tái dùng `safeLocalStorage` ở
 * `use-answer-store.ts` (plan cho phép cả hai hướng, chọn hướng ít khớp nối hơn).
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

/**
 * `/t/:token` VÀ `/j/:slug` luôn sáng (Q4). Đừng thêm route mới vào đây mà không cập
 * nhật `public/theme-init.js` cùng lúc — hai luật lệch nhau là nháy màu lúc chuyển
 * route (`/j/` tối → `/t/` sáng) hoặc tệ hơn, màn thi tối.
 */
export function isExamRoute(pathname: string): boolean {
  return pathname.startsWith('/t/') || pathname.startsWith('/j/')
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
