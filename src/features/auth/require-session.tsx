import { Fragment, useEffect, useRef, type ReactNode } from 'react'
import { Dialog } from 'radix-ui'
import { Navigate, useLocation } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { keepsScreenOnSessionLoss } from './attempt-path'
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
  const doing = keepsScreenOnSessionLoss(pathname)
  const keptUserId = session.status === 'signed-out' && doing ? session.lostUserId : null
  const attemptOwner = useRef<string | null>(null)
  useEffect(() => {
    if (keptUserId !== null) attemptOwner.current = keptUserId
    else if (!doing) attemptOwner.current = null
  }, [keptUserId, doing])

  if (session.status === 'loading') {
    return (
      <CenteredScreen>
        <p className="text-muted-foreground text-center text-sm">Đang kiểm tra đăng nhập…</p>
      </CenteredScreen>
    )
  }
  if (session.status === 'offline') return <OfflineNotice />
  if (session.status === 'signed-out' && keptUserId === null) {
    return (
      <CenteredScreen>
        <LoginForm notice={session.notice} />
      </CenteredScreen>
    )
  }
  // Someone else signed in over a covered attempt: do not open the same exam, and its clock, for them.
  if (session.status === 'signed-in' && doing && attemptOwner.current !== null && attemptOwner.current !== session.userId) {
    return <Navigate to="/" replace />
  }
  // Losing the session mid-attempt covers the screen instead of unmounting it, so the answers survive.
  // Keyed by user: signing in as someone else must not keep the previous person's screens.
  return (
    <>
      {session.status === 'signed-out' && (
        <Dialog.Root open>
          <Dialog.Portal>
            <Dialog.Content aria-describedby={undefined} className="bg-background fixed inset-0 z-[100] overflow-y-auto outline-none">
              <Dialog.Title className="sr-only">Đăng nhập lại</Dialog.Title>
              <CenteredScreen>
                <LoginForm notice={session.notice} keepsWork />
              </CenteredScreen>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      )}
      <div className="contents" {...(keptUserId !== null ? { inert: '' } : {})}>
        <Fragment key={keptUserId ?? (session.status === 'signed-in' ? session.userId : '')}>{children}</Fragment>
      </div>
    </>
  )
}
