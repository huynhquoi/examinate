import { Navigate } from 'react-router-dom'
import { useTeacherSession } from './use-teacher-session'

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const session = useTeacherSession()

  if (session.status === 'loading') {
    return (
      <div className="flex min-h-svh items-center justify-center p-6">
        <p className="text-sm text-muted-foreground">Đang kiểm tra đăng nhập…</p>
      </div>
    )
  }

  if (session.status === 'signed-out') {
    return <Navigate to="/teacher/login" replace />
  }

  return <>{children}</>
}
