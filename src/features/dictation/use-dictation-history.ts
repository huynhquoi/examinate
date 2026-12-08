import { useEffect, useState } from 'react'
import { PracticeRejectedError } from '@/features/practice/practice-api'
import { readIdentityToken } from '@/features/practice/practice-identity-store'
import { dictationHistoryDetail, dictationHistoryList } from './dictation-history-api'
import type { DictationAttemptDetail, DictationAttemptRow } from './dictation-types'

const NO_IDENTITY_MESSAGE = 'Không xác định được học sinh. Vào lại bằng tên.'

type ListState =
  | { status: 'loading' }
  | { status: 'ready'; attempts: DictationAttemptRow[]; page: number; pageSize: number; total: number }
  | { status: 'error'; message: string }

export function useDictationHistoryList(page: number): ListState {
  const [state, setState] = useState<ListState>({ status: 'loading' })

  useEffect(() => {
    setState({ status: 'loading' })

    const token = readIdentityToken()
    if (token === null) {
      setState({ status: 'error', message: NO_IDENTITY_MESSAGE })
      return
    }

    let cancelled = false
    dictationHistoryList(token, page)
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
    const token = readIdentityToken()
    if (token === null) {
      setState({ status: 'error', message: NO_IDENTITY_MESSAGE })
      return
    }

    let cancelled = false
    dictationHistoryDetail(token, attemptId)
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
