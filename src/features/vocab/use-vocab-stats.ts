import { useCallback, useEffect, useState } from 'react'
import { PracticeRejectedError } from '@/features/practice/practice-api'
import { vocabStats } from './vocab-api'
import type { VocabStats } from './vocab-types'

export type VocabStatsState =
  | { status: 'loading' }
  | { status: 'ready'; stats: VocabStats }
  | { status: 'error'; message: string }

export function useVocabStats(): { state: VocabStatsState; reload: () => void } {
  const [state, setState] = useState<VocabStatsState>({ status: 'loading' })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let cancelled = false
    vocabStats()
      .then((stats) => {
        if (!cancelled) setState({ status: 'ready', stats })
      })
      .catch((err) => {
        if (cancelled) return
        setState({
          status: 'error',
          message: err instanceof PracticeRejectedError ? err.message : 'Không tải được thống kê sổ từ.',
        })
      })
    return () => {
      cancelled = true
    }
  }, [version])

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  return { state, reload }
}
