import { useCallback, useEffect, useState } from 'react'
import { PracticeRejectedError } from '@/features/practice/practice-api'
import { vocabList } from './vocab-api'
import type { VocabCard, VocabListParams } from './vocab-types'

export type VocabListState =
  | { status: 'loading' }
  | { status: 'ready'; cards: VocabCard[]; total: number; pageSize: number; exportable: boolean }
  | { status: 'error'; message: string }

const messageOf = (err: unknown) =>
  err instanceof PracticeRejectedError ? err.message : 'Không tải được sổ từ. Thử tải lại trang.'

export function useVocabList(params: VocabListParams) {
  const { deck, q, examId, status, sort, page } = params
  const [state, setState] = useState<VocabListState>({ status: 'loading' })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let cancelled = false
    setState({ status: 'loading' })
    vocabList({ deck, q, examId, status, sort, page })
      .then(({ cards, total, pageSize, exportable }) => {
        if (!cancelled) setState({ status: 'ready', cards, total, pageSize, exportable })
      })
      .catch((err) => {
        if (!cancelled) setState({ status: 'error', message: messageOf(err) })
      })
    return () => {
      cancelled = true
    }
  }, [deck, q, examId, status, sort, page, version])

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  return { state, reload }
}
