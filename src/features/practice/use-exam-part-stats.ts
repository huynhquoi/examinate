import { useEffect, useState } from 'react'
import { practiceHistoryPartStats } from './practice-history-api'
import type { ExamPartStats } from './practice-history-types'

export type ExamPartStatsState =
  | { status: 'loading' }
  | { status: 'ready'; stats: ExamPartStats }
  | { status: 'error' }

export function useExamPartStats(examId: string): ExamPartStatsState {
  const [state, setState] = useState<ExamPartStatsState>({ status: 'loading' })

  useEffect(() => {
    let cancelled = false
    setState({ status: 'loading' })

    practiceHistoryPartStats(examId)
      .then((stats) => {
        if (!cancelled) setState({ status: 'ready', stats })
      })
      .catch(() => {
        // Stats are secondary: the page stays usable, the card shows a muted line.
        if (!cancelled) setState({ status: 'error' })
      })

    return () => {
      cancelled = true
    }
  }, [examId])

  return state
}
