import { safeLocalStorage } from '@/features/exam/use-answer-store'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const KEY = 'examinate:practice-identity'

export function readIdentityToken(): string | null {
  const store = safeLocalStorage()
  if (!store) return null
  try {
    const token = store.getItem(KEY)
    return token !== null && UUID_RE.test(token) ? token : null
  } catch {
    return null
  }
}

export function saveIdentityToken(token: string): void {
  const store = safeLocalStorage()
  if (!store) return
  try {
    store.setItem(KEY, token)
  } catch {
    // Quota full or private mode: student just re-enters their name next visit.
  }
}

export function forgetIdentityToken(): void {
  const store = safeLocalStorage()
  if (!store) return
  try {
    store.removeItem(KEY)
  } catch {
    // Ignore: nothing else to clean up.
  }
}
