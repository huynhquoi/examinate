/**
 * Hai hook fetch thuần cho `/history` (phase 04) — KHÔNG TanStack Query (CLAUDE.md
 * §7), cùng khuôn `useShellStudentName` (`practice-shell.tsx`): `useEffect` +
 * `cancelled`. Không cache, không retry tự động — mỗi lần vào trang là một lời gọi
 * (quy mô vài chục dòng dữ liệu, xem `list-action.ts`).
 *
 * 403 KHÔNG được diễn dịch thành "token chết" ở đây (xem `practice-history-api.ts`)
 * — chỉ trả về state `error` với một câu hiện tại chỗ, không xoá token, không đá về
 * form nhập tên.
 */
import { useEffect, useState } from 'react'
import { PracticeRejectedError } from './practice-api'
import { practiceHistoryDetail, practiceHistoryList } from './practice-history-api'
import { readIdentityToken } from './practice-identity-store'
import type { PracticeAttemptRow, PracticeResult } from './practice-types'

const NO_IDENTITY_MESSAGE = 'Không xác định được học sinh. Vào lại bằng tên.'

type ListState =
  | { status: 'loading' }
  | { status: 'ready'; attempts: PracticeAttemptRow[] }
  | { status: 'error'; message: string }

/** `examId: null` → mọi đề (`/history`). `examId` cụ thể → lọc một đề (tab trong `practice-exam-detail.tsx`). */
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
        if (!cancelled) setState({ status: 'ready', attempts: res.attempts })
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
        // Cố ý KHÔNG hiện `err.message` của server ở đây: `rejectIdentity()` dùng
        // CHUNG một câu ("...vào lại bằng tên") cho cả "token chết" LẪN "lượt của
        // em khác" — hiện nguyên văn sẽ ngụ ý sai là phải nhập lại tên, trong khi
        // route này cố tình KHÔNG đá về form nhập tên (phase-04.md, Key Insights).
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
