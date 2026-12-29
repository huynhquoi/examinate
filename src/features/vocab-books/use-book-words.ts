import { useCallback, useEffect, useState } from 'react'
import { PracticeRejectedError } from '@/features/practice/practice-api'
import { BookNotFoundError } from '@/features/vocab/vocab-api'
import { readBookFilter, readPage } from './book-filter-params'
import { vocabBookWords } from './vocab-books-api'
import type { BookWordPage } from './vocab-books-types'

type State = { data: BookWordPage | null; loading: boolean; error: string | null; bookGone: boolean }

// The previous page stays on screen while the next one loads. `query` is the URL search string: a stable dependency.
export function useBookWords(bookId: string, query: string) {
  const [state, setState] = useState<State>({ data: null, loading: true, error: null, bookGone: false })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let cancelled = false
    const params = new URLSearchParams(query)
    setState((s) => ({ ...s, loading: true, error: null }))
    vocabBookWords(bookId, readBookFilter(params), readPage(params)).then(
      (data) => {
        if (!cancelled) setState({ data, loading: false, error: null, bookGone: false })
      },
      (err) => {
        if (cancelled) return
        const message = err instanceof PracticeRejectedError ? err.message : 'Không tải được danh sách từ. Thử lại.'
        setState((s) => ({ ...s, loading: false, error: message, bookGone: err instanceof BookNotFoundError }))
      },
    )
    return () => {
      cancelled = true
    }
  }, [bookId, query, version])

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  return { ...state, reload }
}
