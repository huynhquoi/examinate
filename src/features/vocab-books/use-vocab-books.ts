import { useCallback, useEffect, useState } from 'react'
import { PracticeRejectedError } from '@/features/practice/practice-api'
import { vocabBookList } from './vocab-books-api'
import type { VocabBook } from './vocab-books-types'

export type VocabBooksState =
  | { status: 'loading' }
  | { status: 'ready'; books: VocabBook[] }
  | { status: 'error'; message: string }

export function useVocabBooks(): { state: VocabBooksState; reload: () => void } {
  const [state, setState] = useState<VocabBooksState>({ status: 'loading' })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let cancelled = false
    vocabBookList().then(
      (books) => {
        if (!cancelled) setState({ status: 'ready', books })
      },
      (err) => {
        if (cancelled) return
        setState({
          status: 'error',
          message: err instanceof PracticeRejectedError ? err.message : 'Không tải được danh sách sổ. Thử lại.',
        })
      },
    )
    return () => {
      cancelled = true
    }
  }, [version])

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  return { state, reload }
}
