import { useCallback, useEffect, useState } from 'react'
import { studyProgress, studyReset } from './practice-study-api'
import type { StudyProgressPart } from './practice-study-types'

export type StudyProgressState =
  | { status: 'loading' }
  | { status: 'ready'; parts: StudyProgressPart[] }
  | { status: 'error' }

export function useStudyProgress(examId: string) {
  const [state, setState] = useState<StudyProgressState>({ status: 'loading' })

  useEffect(() => {
    let cancelled = false
    setState({ status: 'loading' })

    studyProgress(examId)
      .then((parts) => {
        if (!cancelled) setState({ status: 'ready', parts })
      })
      // Progress is secondary: the tab stays usable and just hides the counts.
      .catch(() => {
        if (!cancelled) setState({ status: 'error' })
      })

    return () => {
      cancelled = true
    }
  }, [examId])

  // Throws on failure so the confirm dialog can show the error in place.
  const reset = useCallback(
    async (parts: number[]) => {
      setState({ status: 'ready', parts: await studyReset(examId, parts) })
    },
    [examId],
  )

  return { state, reset }
}
