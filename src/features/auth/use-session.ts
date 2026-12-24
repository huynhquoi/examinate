import { useSyncExternalStore } from 'react'
import { isAuthRetryableFetchError } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase-client'
import { parseOAuthError } from './oauth-return'

export type Session =
  | { status: 'loading' }
  | { status: 'offline' }
  // lostUserId: who was signed in here when the session ended without them asking for it.
  | { status: 'signed-out'; notice: string | null; lostUserId: string | null }
  | { status: 'signed-in'; userId: string; email: string }

// Cleans the URL so a refresh does not show the same error again.
function takeOAuthError(): string | null {
  const { search, hash, pathname } = window.location
  const message = parseOAuthError(search, hash)
  if (message !== null) window.history.replaceState(null, '', pathname)
  return message
}

const EXPIRED_NOTICE = 'Phiên đăng nhập đã hết hạn hoặc tài khoản không còn dùng được. Đăng nhập lại.'

let session: Session = { status: 'loading' }
let started = false
// Read at import time, before supabase-js parses the URL.
let notice = takeOAuthError()
// A Google login comes back as a page load carrying ?code=.
let freshLogin = new URLSearchParams(window.location.search).has('code')
let ending: 'by-user' | 'rejected' | null = null
const listeners = new Set<() => void>()

function set(next: Session) {
  session = next
  listeners.forEach((notify) => notify())
}

function currentUserId(): string | null {
  if (session.status === 'signed-in') return session.userId
  return session.status === 'signed-out' ? session.lostUserId : null
}

function apply(user: { id: string; email?: string } | undefined) {
  if (!user) {
    if (session.status === 'signed-in' && ending !== 'by-user') notice = EXPIRED_NOTICE
    set({ status: 'signed-out', notice, lostUserId: ending === null ? currentUserId() : null })
    notice = null
    ending = null
    return
  }
  const email = user.email ?? ''
  // Token refreshes fire the same event; keep the reference so screens do not re-render.
  if (session.status === 'signed-in' && session.userId === user.id && session.email === email) return
  notice = null
  if (session.status === 'signed-out') freshLogin = true
  set({ status: 'signed-in', userId: user.id, email })
}

function start() {
  started = true
  supabase.auth.onAuthStateChange((event, s) => {
    // The initial event cannot tell "signed out" from "could not refresh"; getSession() below can.
    if (event !== 'INITIAL_SESSION') apply(s?.user)
  })
  void supabase.auth.getSession().then(({ data, error }) => {
    if (isAuthRetryableFetchError(error)) set({ status: 'offline' })
    else apply(data.session?.user)
  })
}

function subscribe(notify: () => void) {
  if (!started) start()
  listeners.add(notify)
  return () => {
    listeners.delete(notify)
  }
}

export function useSession(): Session {
  return useSyncExternalStore(subscribe, () => session)
}

export function useSessionUserId(): string | null {
  const current = useSession()
  return current.status === 'signed-in' ? current.userId : null
}

// True once after a login, so only that moment picks a landing page by role.
export function takeFreshLogin(): boolean {
  const fresh = freshLogin
  freshLogin = false
  return fresh
}

// Local scope: signing out here must not end the session on the user's other device.
export async function signOut(): Promise<void> {
  ending = 'by-user'
  await supabase.auth.signOut({ scope: 'local' })
  ending = null
  // With an expired token and no network, supabase-js keeps the session and only returns an error.
  if (session.status !== 'signed-in') return
  window.alert('Mất kết nối nên chưa đăng xuất được. Kiểm tra mạng rồi thử lại.')
}

// The server no longer accepts this account: back to the login form, with the reason.
export async function expireSession(): Promise<void> {
  // Already signed out: a second sign-out event would drop the attempt kept under the login form.
  if (session.status !== 'signed-in') return
  ending = 'rejected'
  await supabase.auth.signOut({ scope: 'local' })
  ending = null
}
