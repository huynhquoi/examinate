import { Fragment, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { isDoingAttempt } from './attempt-path'
import { LoginForm } from './login-form'
import { useSession } from './use-session'

export function CenteredScreen({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-svh items-center justify-center p-6">
      <div className="w-full max-w-md">{children}</div>
    </div>
  )
}

export function OfflineNotice() {
  return (
    <CenteredScreen>
      <div className="space-y-4 text-center">
        <p className="text-sm">Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.</p>
        <Button onClick={() => window.location.reload()}>Thử lại</Button>
      </div>
    </CenteredScreen>
  )
}

export function RequireSession({ children }: { children: ReactNode }) {
  const session = useSession()
  const { pathname } = useLocation()

  if (session.status === 'loading') {
    return (
      <CenteredScreen>
        <p className="text-muted-foreground text-center text-sm">Đang kiểm tra đăng nhập…</p>
      </CenteredScreen>
    )
  }
  if (session.status === 'offline') return <OfflineNotice />
  // Losing the session mid-attempt covers the screen instead of unmounting it, so the answers survive.
  const keptUserId = session.status === 'signed-out' && isDoingAttempt(pathname) ? session.lostUserId : null
  if (session.status === 'signed-out' && keptUserId === null) {
    return (
      <CenteredScreen>
        <LoginForm notice={session.notice} />
      </CenteredScreen>
    )
  }
  // Keyed by user: signing in as someone else must not keep the previous person's screens.
  return (
    <>
      {session.status === 'signed-out' && (
        <div className="bg-background fixed inset-0 z-[100] overflow-y-auto">
          <CenteredScreen>
            <LoginForm notice={session.notice} keepsWork />
          </CenteredScreen>
        </div>
      )}
      <div className="contents" {...(keptUserId !== null ? { inert: '' } : {})}>
        <Fragment key={keptUserId ?? (session.status === 'signed-in' ? session.userId : '')}>{children}</Fragment>
      </div>
    </>
  )
}
