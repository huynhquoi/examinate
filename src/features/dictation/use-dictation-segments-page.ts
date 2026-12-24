import { useEffect, useState } from 'react'
import { IdentityExpiredError, PracticeRejectedError } from '@/features/practice/practice-api'
import { useIdentityExpiry } from '@/features/practice/use-identity-expiry'
import { dictationSegments, type DictationSegmentsInput } from './dictation-segments-api'
import type { DictationSegment } from './dictation-types'

export type SegmentsPageState =
  | { status: 'loading' }
  | { status: 'need-identify' }
  | { status: 'ready'; segments: DictationSegment[]; page: number; pageSize: number; total: number }
  | { status: 'error'; message: string }

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError'
}

export function useDictationSegmentsPage({ part, unattemptedOnly, page }: DictationSegmentsInput) {
  const identity = useIdentityExpiry()
  const [state, setState] = useState<SegmentsPageState>({ status: 'loading' })

  useEffect(() => {
    if (identity.token === null) {
      setState({ status: 'need-identify' })
      return
    }

    const controller = new AbortController()
    // Keep the previous page on screen while the next filter loads, so the filter chips keep focus.
    setState((prev) => (prev.status === 'ready' ? prev : { status: 'loading' }))

    dictationSegments(identity.token, { part, unattemptedOnly, page }, controller.signal)
      .then((res) => setState({ status: 'ready', ...res }))
      .catch((err: unknown) => {
        if (isAbortError(err)) return
        if (err instanceof IdentityExpiredError) {
          identity.reportExpired()
          return
        }
        setState({
          status: 'error',
          message:
            err instanceof PracticeRejectedError ? err.message : 'Không tải được danh sách đoạn nghe.',
        })
      })

    return () => controller.abort()
  }, [identity.token, identity.reportExpired, part, unattemptedOnly, page])

  return state
}
