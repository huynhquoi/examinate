import { useCallback, useRef, useState } from 'react'
import { PracticeRejectedError } from '@/features/practice/practice-api'
import { readLastDeck } from '@/features/vocab/last-vocab-deck-store'
import { VocabConflictError, vocabCreate, vocabDeckList } from '@/features/vocab/vocab-api'
import { normalizeVocabWord, VOCAB_LIMITS } from '@/lib/vocab/vocab-text'
import type { GroupVocabEntry } from './explanation-parse'

export type SaveStatus =
  | { state: 'saving' }
  | { state: 'saved' }
  | { state: 'exists' }
  | { state: 'error'; message: string; capped?: boolean }

type Keyed = Record<string, SaveStatus>

const keyOf = (word: string) => word.trim().toLowerCase()
const clip = (s: string, max: number) => [...s].slice(0, max).join('')

function errorStatus(err: unknown): SaveStatus {
  if (err instanceof VocabConflictError) {
    if (err.code === 'duplicate_word') return { state: 'exists' }
    return { state: 'error', message: err.message, capped: err.code === 'card_cap_reached' }
  }
  if (err instanceof PracticeRejectedError) return { state: 'error', message: err.message }
  return { state: 'error', message: 'Không lưu được. Kiểm tra mạng rồi thử lại.' }
}

export function useSaveVocabEntries(examId: string, groupId: string) {
  const [status, setStatus] = useState<Keyed>({})
  const [summary, setSummary] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const deckRef = useRef<Promise<string | null> | null>(null)
  const statusRef = useRef<Keyed>({})

  const put = (word: string, s: SaveStatus) => {
    statusRef.current = { ...statusRef.current, [keyOf(word)]: s }
    setStatus(statusRef.current)
  }

  // The remembered deck may have been deleted elsewhere; fall back to "Chưa phân loại".
  const resolveDeck = () => {
    deckRef.current ??= (async () => {
      const last = readLastDeck()
      if (last === null) return null
      try {
        const { decks } = await vocabDeckList()
        return decks.some((d) => d.id === last) ? last : null
      } catch {
        return null
      }
    })()
    return deckRef.current
  }

  const saveOne = useCallback(
    async (entry: GroupVocabEntry): Promise<SaveStatus> => {
      put(entry.word, { state: 'saving' })
      let result: SaveStatus
      const word = normalizeVocabWord(entry.word)
      if ([...word].length > VOCAB_LIMITS.wordMax || word === '') {
        result = { state: 'error', message: `Từ phải dài 1–${VOCAB_LIMITS.wordMax} ký tự.` }
      } else {
        try {
          const deckId = await resolveDeck()
          await vocabCreate(
            {
              word,
              meaning: clip(entry.meaning, VOCAB_LIMITS.meaningMax),
              contextSentence: clip(entry.example ?? '', VOCAB_LIMITS.contextMax),
              deckId,
            },
            { kind: 'practice', examId, groupId, questionId: entry.questionId },
          )
          result = { state: 'saved' }
        } catch (err) {
          result = errorStatus(err)
        }
      }
      put(entry.word, result)
      return result
    },
    [examId, groupId],
  )

  const saveAll = useCallback(
    async (entries: GroupVocabEntry[]) => {
      setBusy(true)
      setSummary(null)
      let saved = 0
      let existed = 0
      let failed = 0
      for (const entry of entries) {
        const prev = statusRef.current[keyOf(entry.word)]
        if (prev?.state === 'saved' || prev?.state === 'exists') continue
        const r = await saveOne(entry)
        if (r.state === 'saved') saved++
        else if (r.state === 'exists') existed++
        else failed++
        // Card cap: every remaining save would fail the same way.
        if (r.state === 'error' && r.capped) break
      }
      const parts = [`Đã lưu ${saved} từ`, `${existed} từ đã có`]
      if (failed > 0) parts.push(`${failed} từ lỗi`)
      setSummary(parts.join(' · '))
      setBusy(false)
    },
    [saveOne],
  )

  return { status, summary, busy, saveOne, saveAll }
}
