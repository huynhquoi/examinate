import { useEffect } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { useAccountRole } from '@/features/auth/use-account-role'
import { LoginForm } from '@/features/auth/login-form'
import { CenteredScreen, OfflineNotice } from '@/features/auth/require-session'
import { signOut, takeFreshLogin, useSession } from '@/features/auth/use-session'
import { StaffRoleContext } from './staff-role'

function GateMessage({ message, children }: { message: string; children?: React.ReactNode }) {
  return (
    <div className="flex min-h-[60vh] w-full flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-sm text-muted-foreground">{message}</p>
      {children}
    </div>
  )
}

export function RequireStaff({ adminOnly, children }: { adminOnly: boolean; children: React.ReactNode }) {
  const session = useSession()
  const { pathname } = useLocation()
  const account = useAccountRole(session.status === 'signed-in' ? session.userId : null)

  // Signed in right here, so opening / later must not be treated as the landing page of that login.
  useEffect(() => {
    if (adminOnly && session.status === 'signed-in') takeFreshLogin()
  }, [adminOnly, session.status])

  if (session.status === 'signed-out') {
    return (
      <CenteredScreen>
        <LoginForm notice={session.notice} />
      </CenteredScreen>
    )
  }

  if (session.status === 'offline') return <OfflineNotice />

  if (session.status === 'loading' || account.status === 'loading') {
    return <GateMessage message="Đang kiểm tra đăng nhập…" />
  }

  if (account.status === 'error') {
    return (
      <GateMessage message="Không kiểm tra được quyền của tài khoản. Kiểm tra mạng rồi thử lại.">
        <div className="flex gap-2">
          <Button onClick={() => window.location.reload()}>Thử lại</Button>
          <Button variant="outline" onClick={() => void signOut()}>
            Đăng xuất
          </Button>
        </div>
      </GateMessage>
    )
  }

  // Display gate only: RLS and requireRole() enforce the role on the server.
  if (account.role !== 'admin' && (adminOnly || account.role !== 'teacher')) {
    return (
      <GateMessage message={adminOnly ? 'Trang này chỉ dành cho quản trị viên.' : 'Trang này chỉ dành cho giáo viên.'}>
        <Button variant="outline" asChild>
          <Link to="/">Về trang chủ</Link>
        </Button>
      </GateMessage>
    )
  }

  // The admin has the same screens under /admin.
  if (!adminOnly && account.role === 'admin') return <Navigate to={`/admin${pathname}`} replace />

  return <StaffRoleContext.Provider value={account.role}>{children}</StaffRoleContext.Provider>
}
