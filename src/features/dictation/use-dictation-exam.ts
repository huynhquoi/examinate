import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { IdentityExpiredError, PracticeRejectedError } from '@/features/practice/practice-api'
import { practiceExamDetail } from '@/features/practice/practice-exam-api'
import { expireSession } from '@/features/auth/use-session'
import { dictationStart } from './dictation-api'
import type { DictationGroup } from './dictation-types'
import { useDictationAudioRefresh } from './use-dictation-audio-refresh'

export type DictationExamState =
  | { status: 'loading' }
  | { status: 'ready' }
  | {
      status: 'error'
      message: string
      retryable: boolean
    }

export function useDictationExam(examId: string) {
  const navigate = useNavigate()
  const [state, setState] = useState<DictationExamState>({ status: 'loading' })
  const [examTitle, setExamTitle] = useState('')
  const [groups, setGroups] = useState<DictationGroup[]>([])
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    setState({ status: 'loading' })

    practiceExamDetail(examId).then(
      (exam) =>
        dictationStart(exam.id).then(
          (freshGroups) => {
            if (cancelled) return
            setExamTitle(exam.title)
            setGroups(freshGroups)
            setState({ status: 'ready' })
          },
          (err: unknown) => {
            if (cancelled) return
            setState(
              err instanceof PracticeRejectedError
                ? { status: 'error', message: err.message, retryable: false }
                : {
                    status: 'error',
                    message: 'Không mở được luyện nghe cho đề này. Kiểm tra mạng rồi thử lại.',
                    retryable: true,
                  },
            )
          },
        ),
      (err: unknown) => {
        if (cancelled) return
        if (err instanceof IdentityExpiredError) {
          void expireSession()
          return
        }
        navigate('/dictation', { replace: true })
      },
    )
    return () => {
      cancelled = true
    }
  }, [examId, reloadKey, navigate])

  const retry = useCallback(() => {
    setReloadKey((k) => k + 1)
  }, [])

  const refreshAudioUrls = useDictationAudioRefresh(setGroups)

  return { state, examTitle, groups, retry, refreshAudioUrls }
}
