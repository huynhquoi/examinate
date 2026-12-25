import { useEffect, useState } from 'react'
import { IdentityExpiredError, PracticeRejectedError } from './practice-api'
import { ExamUnavailableError, practiceExamDetail, type PracticeExamDetailData } from './practice-exam-api'
import { expireSession } from '@/features/auth/use-session'

export type ExamPageState =
  | { status: 'loading' }
  | { status: 'ready'; exam: PracticeExamDetailData }
  | { status: 'unavailable' }
  | { status: 'error'; message: string }

export function usePracticeExamPage(examId: string) {
  const [state, setState] = useState<ExamPageState>({ status: 'loading' })

  useEffect(() => {
    let cancelled = false
    setState({ status: 'loading' })

    practiceExamDetail(examId)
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
          void expireSession()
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
  }, [examId])

  return state
}
