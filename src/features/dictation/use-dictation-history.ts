import { useEffect, useState } from 'react'
import { PracticeRejectedError } from '@/features/practice/practice-api'
import { dictationHistoryDetail, dictationHistoryList } from './dictation-history-api'
import type { DictationAttemptDetail, DictationAttemptRow } from './dictation-types'

type ListState =
  | { status: 'loading' }
  | { status: 'ready'; attempts: DictationAttemptRow[]; page: number; pageSize: number; total: number }
  | { status: 'error'; message: string }

export function useDictationHistoryList(page: number): ListState {
  const [state, setState] = useState<ListState>({ status: 'loading' })

  useEffect(() => {
    setState({ status: 'loading' })


    let cancelled = false
    dictationHistoryList(page)
      .then((res) => {
        if (!cancelled) setState({ status: 'ready', ...res })
      })
      .catch((err) => {
        if (cancelled) return
        setState({
          status: 'error',
          message: err instanceof PracticeRejectedError ? err.message : 'Không tải được lịch sử luyện nghe.',
        })
      })
    return () => {
      cancelled = true
    }
  }, [page])

  return state
}

type DetailState =
  | { status: 'loading' }
  | { status: 'ready'; detail: DictationAttemptDetail }
  | { status: 'error'; message: string }

export function useDictationAttemptDetail(attemptId: string | undefined): DetailState {
  const [state, setState] = useState<DetailState>({ status: 'loading' })

  useEffect(() => {
    setState({ status: 'loading' })

    if (!attemptId) {
      setState({ status: 'error', message: 'Thiếu mã lượt luyện nghe.' })
      return
    }

    let cancelled = false
    dictationHistoryDetail(attemptId)
      .then((detail) => {
        if (!cancelled) setState({ status: 'ready', detail })
      })
      .catch((err) => {
        if (cancelled) return
        setState({
          status: 'error',
          message: err instanceof PracticeRejectedError ? 'Không xem được lượt này.' : 'Không tải được. Thử tải lại trang.',
        })
      })
    return () => {
      cancelled = true
    }
  }, [attemptId])

  return state
}
