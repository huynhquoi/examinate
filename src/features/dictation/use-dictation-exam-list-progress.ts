import { useEffect, useState } from 'react'
import { dictationExamProgress, type DictationExamProgress } from './dictation-exam-progress-api'

export type ExamListProgress =
  | { status: 'loading' }
  // Progress is only a hint: on failure the cards fall back to a plain "open" button.
  | { status: 'unavailable' }
  | { status: 'ready'; byExam: Map<string, DictationExamProgress> }

export function useDictationExamListProgress(examIds: string[]): ExamListProgress {
  const [state, setState] = useState<ExamListProgress>({ status: 'loading' })
  const key = examIds.join(',')

  useEffect(() => {
    if (key === '') {
      setState({ status: 'unavailable' })
      return
    }

    setState({ status: 'loading' })
    const controller = new AbortController()
    dictationExamProgress(key.split(','), controller.signal).then(
      (rows) =>
        setState({
          status: 'ready',
          byExam: new Map(rows.map((r) => [r.examId, r])),
        }),
      () => {
        if (!controller.signal.aborted) setState({ status: 'unavailable' })
      },
    )
    return () => controller.abort()
  }, [key])

  return state
}
