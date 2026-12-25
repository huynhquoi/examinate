import { useEffect, useState } from 'react'
import { IdentityExpiredError } from '@/features/practice/practice-api'
import { expireSession } from '@/features/auth/use-session'
import { fetchStudentHome, type StudentHome } from './student-home-api'

export type StudentHomeState =
  | { status: 'loading' }
  | { status: 'ready'; home: StudentHome }
  | { status: 'error'; message: string }

export function useStudentHome() {
  const [state, setState] = useState<StudentHomeState>({ status: 'loading' })

  useEffect(() => {
    const controller = new AbortController()
    setState({ status: 'loading' })

    fetchStudentHome(controller.signal)
      .then((home) => setState({ status: 'ready', home }))
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        if (err instanceof IdentityExpiredError) {
          void expireSession()
          return
        }
        setState({ status: 'error', message: 'Không tải được trang chủ.' })
      })

    return () => controller.abort()
  }, [])

  return state
}
