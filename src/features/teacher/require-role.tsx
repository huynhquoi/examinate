import { Link, Outlet } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { useAccountRole } from '@/features/auth/use-account-role'
import { LoginForm } from '@/features/auth/login-form'
import { CenteredScreen, OfflineNotice } from '@/features/auth/require-session'
import { signOut, useSession } from '@/features/auth/use-session'
import { StaffRoleContext, useIsAdmin } from './staff-role'

function GateMessage({ message, children }: { message: string; children?: React.ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-sm text-muted-foreground">{message}</p>
      {children}
    </div>
  )
}

export function RequireStaff({ children }: { children: React.ReactNode }) {
  const session = useSession()
  const account = useAccountRole(session.status === 'signed-in' ? session.userId : null)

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
  if (account.role !== 'admin' && account.role !== 'teacher') {
    return (
      <GateMessage message="Tài khoản không có quyền vào khu quản lý.">
        <Button variant="outline" asChild>
          <Link to="/">Về trang luyện tập</Link>
        </Button>
      </GateMessage>
    )
  }

  return <StaffRoleContext.Provider value={account.role}>{children}</StaffRoleContext.Provider>
}

export function RequireAdmin() {
  if (useIsAdmin()) return <Outlet />
  return <p className="text-muted-foreground py-10 text-center text-sm">Trang này chỉ dành cho quản trị viên.</p>
}
