import { useCallback, useRef, useState } from 'react'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import { practiceJoin, PracticeRejectedError } from './practice-api'
import { forgetIdentityToken, readIdentityToken, saveIdentityToken } from './practice-identity-store'

export type IdentityExpiry = {
  token: string | null
  reportExpired: () => void
  submitName: (name: string) => void
  submitting: boolean
  rejected: string | null
  failed: string | null
  retry: () => void
}

export function useIdentityExpiry(): IdentityExpiry {
  const [token, setToken] = useState<string | null>(() => readIdentityToken())
  const guard = useSubmitGuard()
  const [rejected, setRejected] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const lastNameRef = useRef<string | null>(null)

  const reportExpired = useCallback(() => {
    forgetIdentityToken()
    setToken(null)
  }, [])

  const join = useCallback((name: string) => {
    lastNameRef.current = name
    setRejected(null)
    setFailed(null)
    void guard.run(async () => {
      try {
        const { identityToken } = await practiceJoin(name)
        saveIdentityToken(identityToken)
        setToken(identityToken)
      } catch (err) {
        if (err instanceof PracticeRejectedError) {
          setRejected(err.message)
          return
        }
        setFailed('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.')
      }
    })
  }, [guard.run])

  const submitName = useCallback((name: string) => join(name), [join])

  const retry = useCallback(() => {
    const name = lastNameRef.current
    if (name === null) return
    join(name)
  }, [join])

  return { token, reportExpired, submitName, submitting: guard.pending, rejected, failed, retry }
}
