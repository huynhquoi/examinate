import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { IdentityExpiredError, PracticeRejectedError } from '@/features/practice/practice-api'
import { practiceExamDetail } from '@/features/practice/practice-exam-api'
import { forgetIdentityToken, readIdentityToken } from '@/features/practice/practice-identity-store'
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
  const [identityToken, setIdentityToken] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    const token = readIdentityToken()
    if (token === null) {
      window.location.assign('/')
      return
    }
    setIdentityToken(token)

    let cancelled = false
    setState({ status: 'loading' })

    practiceExamDetail(token, examId).then(
      (exam) =>
        dictationStart(token, exam.id).then(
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
          forgetIdentityToken()
          window.location.assign('/')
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

  const refreshAudioUrls = useDictationAudioRefresh(identityToken, setGroups)

  return { state, examTitle, groups, identityToken, retry, refreshAudioUrls }
}
