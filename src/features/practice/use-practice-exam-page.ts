/**
 * Tải MỘT đề theo `examId` cho `/practice/:examId` (phase 02, Key Insight #2) — qua
 * `practice-exam?action=detail`, KHÔNG dò trong danh sách hub (hub giờ chỉ có trang
 * hiện tại — bookmark một đề ở trang 3 sẽ không có gì để dò).
 */
import { useEffect, useState } from 'react'
import { IdentityExpiredError, PracticeRejectedError } from './practice-api'
import { ExamUnavailableError, practiceExamDetail } from './practice-exam-api'
import type { PracticeExamCard } from './practice-types'
import { useIdentityExpiry } from './use-identity-expiry'

export type ExamPageState =
  | { status: 'loading' }
  | { status: 'need-identify' }
  | { status: 'ready'; exam: PracticeExamCard }
  /** 404 `exam_unavailable` — đề không tồn tại hoặc GV đã ẩn (CLAUDE.md §9, gộp một lỗi). */
  | { status: 'unavailable' }
  | { status: 'error'; message: string }

export function usePracticeExamPage(examId: string) {
  const identity = useIdentityExpiry()
  const [state, setState] = useState<ExamPageState>({ status: 'loading' })

  useEffect(() => {
    if (identity.token === null) {
      setState({ status: 'need-identify' })
      return
    }

    let cancelled = false
    setState({ status: 'loading' })

    practiceExamDetail(identity.token, examId)
      .then((exam) => {
        if (!cancelled) setState({ status: 'ready', exam })
      })
      .catch((err: unknown) => {
        if (cancelled) return
        if (err instanceof ExamUnavailableError) {
          setState({ status: 'unavailable' })
          return
        }
        if (err instanceof IdentityExpiredError) {
          identity.reportExpired()
          return
        }
        setState({
          status: 'error',
          message: err instanceof PracticeRejectedError ? err.message : 'Không tải được đề.',
        })
      })

    return () => {
      cancelled = true
    }
  }, [identity.token, examId])

  return { state, identity }
}
