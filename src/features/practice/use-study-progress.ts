import { useCallback, useEffect, useState } from 'react'
import { studyProgress, studyReset } from './practice-study-api'
import type { StudyProgressPart } from './practice-study-types'

export type StudyProgressState =
  | { status: 'loading' }
  | { status: 'ready'; parts: StudyProgressPart[] }
  | { status: 'error' }

export function useStudyProgress(identityToken: string | null, examId: string) {
  const [state, setState] = useState<StudyProgressState>(
    identityToken ? { status: 'loading' } : { status: 'error' },
  )

  useEffect(() => {
    if (!identityToken) return
    let cancelled = false
    setState({ status: 'loading' })

    studyProgress(identityToken, examId)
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
  }, [identityToken, examId])

  // Throws on failure so the confirm dialog can show the error in place.
  const reset = useCallback(
    async (parts: number[]) => {
      if (!identityToken) throw new Error('Thiếu định danh.')
      setState({ status: 'ready', parts: await studyReset(identityToken, examId, parts) })
    },
    [identityToken, examId],
  )

  return { state, reset }
}
