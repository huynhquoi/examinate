import { useEffect, useState } from 'react'
import { IdentityExpiredError } from '@/features/practice/practice-api'
import { useIdentityExpiry } from '@/features/practice/use-identity-expiry'
import { fetchStudentHome, type StudentHome } from './student-home-api'

export type StudentHomeState =
  | { status: 'loading' }
  | { status: 'need-identify' }
  | { status: 'ready'; home: StudentHome }
  | { status: 'error'; message: string }

export function useStudentHome() {
  const identity = useIdentityExpiry()
  const [state, setState] = useState<StudentHomeState>({ status: 'loading' })

  useEffect(() => {
    if (identity.token === null) {
      setState({ status: 'need-identify' })
      return
    }

    const controller = new AbortController()
    setState({ status: 'loading' })

    fetchStudentHome(identity.token, controller.signal)
      .then((home) => setState({ status: 'ready', home }))
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        if (err instanceof IdentityExpiredError) {
          identity.reportExpired()
          return
        }
        setState({ status: 'error', message: 'Không tải được trang chủ.' })
      })

    return () => controller.abort()
  }, [identity.token])

  return { state, identity }
}
