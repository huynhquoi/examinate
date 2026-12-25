import { useEffect, useState } from 'react'
import { IdentityExpiredError, PracticeRejectedError } from '@/features/practice/practice-api'
import { expireSession } from '@/features/auth/use-session'
import { dictationSegments, type DictationSegmentsInput } from './dictation-segments-api'
import type { DictationSegment } from './dictation-types'

export type SegmentsPageState =
  | { status: 'loading' }
  | { status: 'ready'; segments: DictationSegment[]; page: number; pageSize: number; total: number }
  | { status: 'error'; message: string }

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError'
}

export function useDictationSegmentsPage({ part, unattemptedOnly, page }: DictationSegmentsInput) {
  const [state, setState] = useState<SegmentsPageState>({ status: 'loading' })

  useEffect(() => {
    const controller = new AbortController()
    // Keep the previous page on screen while the next filter loads, so the filter chips keep focus.
    setState((prev) => (prev.status === 'ready' ? prev : { status: 'loading' }))

    dictationSegments({ part, unattemptedOnly, page }, controller.signal)
      .then((res) => setState({ status: 'ready', ...res }))
      .catch((err: unknown) => {
        if (isAbortError(err)) return
        if (err instanceof IdentityExpiredError) {
          void expireSession()
          return
        }
        setState({
          status: 'error',
          message:
            err instanceof PracticeRejectedError ? err.message : 'Không tải được danh sách đoạn nghe.',
        })
      })

    return () => controller.abort()
  }, [part, unattemptedOnly, page])

  return state
}
