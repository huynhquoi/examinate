import { useCallback, useRef, useState } from 'react'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import { practiceJoin, PracticeRejectedError } from './practice-api'
import { readIdentityToken, saveIdentityToken } from './practice-identity-store'

export type IdentityGate = {
  token: string | null
  submitName: (name: string) => void
  retry: () => void
  submitting: boolean
  rejected: string | null
  failed: string | null
}

export function useIdentityGate(): IdentityGate {
  const [token, setToken] = useState<string | null>(() => readIdentityToken())
  const guard = useSubmitGuard()
  const [rejected, setRejected] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)

  const lastNameRef = useRef<string | null>(null)

  const join = useCallback(
    (name: string) => {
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
    },
    [guard.run],
  )

  const submitName = useCallback((name: string) => join(name), [join])

  const retry = useCallback(() => {
    const name = lastNameRef.current
    if (name === null) return
    join(name)
  }, [join])

  return { token, submitName, retry, submitting: guard.pending, rejected, failed }
}
