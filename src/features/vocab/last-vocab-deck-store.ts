import { safeLocalStorage } from '@/features/exam/use-answer-store'

const KEY = 'examinate:vocab-last-deck'

export function readLastDeck(): string | null {
  try {
    return safeLocalStorage()?.getItem(KEY) ?? null
  } catch {
    return null
  }
}

export function saveLastDeck(deckId: string | null): void {
  const store = safeLocalStorage()
  if (!store) return
  try {
    if (deckId === null) store.removeItem(KEY)
    else store.setItem(KEY, deckId)
  } catch {
    // Quota full or private mode: the dialog just starts on "Chưa phân loại".
  }
}
