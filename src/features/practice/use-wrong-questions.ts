import { useCallback, useEffect, useState } from 'react'
import { practiceExamWrong, type PracticeExamAnswers } from './practice-exam-api'
import { classifyStudyError } from './practice-study-api'
import type { StudyLoadError } from './practice-study-types'

export type WrongQuestionsState =
  | { status: 'loading' }
  | { status: 'ready'; data: PracticeExamAnswers }
  | { status: 'error'; error: StudyLoadError }

export function useWrongQuestions(identityToken: string, examId: string) {
  const [state, setState] = useState<WrongQuestionsState>({ status: 'loading' })
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    setState({ status: 'loading' })

    practiceExamWrong(identityToken, examId)
      .then((data) => {
        if (!cancelled) setState({ status: 'ready', data })
      })
      .catch((err: unknown) => {
        if (!cancelled) setState({ status: 'error', error: classifyStudyError(err, 'Không tải được câu sai. Thử lại.') })
      })

    return () => {
      cancelled = true
    }
  }, [identityToken, examId, reloadKey])

  return { state, retry: useCallback(() => setReloadKey((k) => k + 1), []) }
}
