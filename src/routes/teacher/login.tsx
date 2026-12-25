import { Navigate } from 'react-router-dom'
import { RequireSession } from '@/features/auth/require-session'

export function TeacherLogin() {
  return (
    <RequireSession>
      <Navigate to="/teacher" replace />
    </RequireSession>
  )
}
