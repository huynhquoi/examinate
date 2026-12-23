import { useCallback, useEffect, useState } from 'react'
import { PracticeRejectedError } from '@/features/practice/practice-api'
import { vocabDeckList } from './vocab-api'
import type { VocabDeckSummary } from './vocab-types'

export type VocabDecksState =
  | { status: 'loading' }
  | { status: 'ready'; summary: VocabDeckSummary }
  | { status: 'error'; message: string }

export function useVocabDecks(): { state: VocabDecksState; reload: () => void } {
  const [state, setState] = useState<VocabDecksState>({ status: 'loading' })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let cancelled = false
    vocabDeckList()
      .then((summary) => {
        if (!cancelled) setState({ status: 'ready', summary })
      })
      .catch((err) => {
        if (cancelled) return
        setState({
          status: 'error',
          message: err instanceof PracticeRejectedError ? err.message : 'Không tải được danh sách bộ từ.',
        })
      })
    return () => {
      cancelled = true
    }
  }, [version])

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  return { state, reload }
}
