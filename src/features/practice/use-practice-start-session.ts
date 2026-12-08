import { useCallback, useEffect, useState } from 'react'
import { PracticeRejectedError, practiceStart } from './practice-api'
import { parsePracticeStepParams } from './practice-step-params'
import type { PracticeExamCard, PracticeSession as PracticeSessionData } from './practice-types'

export type PracticeDoingInput = {
  examTitle: string
  parts: number[] | null
  session: PracticeSessionData
}

type SessionStatus =
  | { status: 'invalid' }
  | { status: 'starting' }
  | { status: 'ready'; input: PracticeDoingInput }
  | { status: 'error'; message: string }

export type UsePracticeStartSessionResult = SessionStatus & { retry: () => void }

export function usePracticeStartSession(
  identityToken: string,
  exam: PracticeExamCard,
  search: string,
): UsePracticeStartSessionResult {
  const [status, setStatus] = useState<SessionStatus>({ status: 'starting' })
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    const parsed = parsePracticeStepParams(new URLSearchParams(search), exam.parts)
    if (!parsed.ok) {
      setStatus({ status: 'invalid' })
      return
    }
    const { parts, timer } = parsed.value

    // Ignore stale responses (StrictMode double mount, fast navigation); start is an idempotent upsert.
    let cancelled = false
    setStatus({ status: 'starting' })

    practiceStart(
      identityToken,
      parts === null
        ? { examId: exam.id, scope: 'full' }
        : { examId: exam.id, scope: 'part', parts, ...(timer !== null ? { selfTimerSeconds: timer } : {}) },
    )
      .then((session) => {
        if (cancelled) return
        setStatus({ status: 'ready', input: { examTitle: exam.title, parts, session } })
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setStatus({
          status: 'error',
          message:
            err instanceof PracticeRejectedError ? err.message : 'Không bắt đầu được lượt luyện tập này. Thử lại.',
        })
      })

    return () => {
      cancelled = true
    }
  }, [identityToken, exam, search, reloadKey])

  const retry = useCallback(() => setReloadKey((k) => k + 1), [])

  return { ...status, retry }
}
