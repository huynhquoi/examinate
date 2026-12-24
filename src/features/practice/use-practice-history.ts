import { useEffect, useState } from 'react'
import { PracticeRejectedError } from './practice-api'
import { practiceHistoryDetail, practiceHistoryList } from './practice-history-api'
import { readIdentityToken } from './practice-identity-store'
import type { PracticeAttemptRow, StudySessionRow } from './practice-history-types'
import type { PracticeResult } from './practice-types'

const NO_IDENTITY_MESSAGE = 'Không xác định được học sinh. Vào lại bằng tên.'

type ListState =
  | { status: 'loading' }
  | { status: 'ready'; attempts: PracticeAttemptRow[]; studySessions: StudySessionRow[] }
  | { status: 'error'; message: string }

export function usePracticeHistoryList(examId: string | null): ListState {
  const [state, setState] = useState<ListState>({ status: 'loading' })

  useEffect(() => {
    setState({ status: 'loading' })

    const token = readIdentityToken()
    if (token === null) {
      setState({ status: 'error', message: NO_IDENTITY_MESSAGE })
      return
    }

    let cancelled = false
    practiceHistoryList(token, examId ?? undefined)
      .then((res) => {
        if (!cancelled) setState({ status: 'ready', attempts: res.attempts, studySessions: res.studySessions })
      })
      .catch((err) => {
        if (cancelled) return
        setState({
          status: 'error',
          message: err instanceof PracticeRejectedError
            ? err.message
            : 'Không tải được lịch sử luyện tập.',
        })
      })
    return () => {
      cancelled = true
    }
  }, [examId])

  return state
}

type DetailState =
  | { status: 'loading' }
  | { status: 'ready'; result: PracticeResult }
  | { status: 'error'; message: string }

export function usePracticeAttemptDetail(attemptId: string | undefined): DetailState {
  const [state, setState] = useState<DetailState>({ status: 'loading' })

  useEffect(() => {
    setState({ status: 'loading' })

    if (!attemptId) {
      setState({ status: 'error', message: 'Thiếu mã lượt luyện tập.' })
      return
    }
    const token = readIdentityToken()
    if (token === null) {
      setState({ status: 'error', message: NO_IDENTITY_MESSAGE })
      return
    }

    let cancelled = false
    practiceHistoryDetail(token, attemptId)
      .then((result) => {
        if (!cancelled) setState({ status: 'ready', result })
      })
      .catch((err) => {
        if (cancelled) return
        setState({
          status: 'error',
          message: err instanceof PracticeRejectedError
            ? 'Không xem được lượt này.'
            : 'Không tải được. Thử tải lại trang.',
        })
      })
    return () => {
      cancelled = true
    }
  }, [attemptId])

  return state
}
