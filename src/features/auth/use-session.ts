import { useSyncExternalStore } from 'react'
import { isAuthRetryableFetchError } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase-client'
import { forgetIdentityToken } from '@/features/practice/practice-identity-store'
import { parseOAuthError } from './oauth-return'

export type Session =
  | { status: 'loading' }
  | { status: 'offline' }
  | { status: 'signed-out'; notice: string | null }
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
let leaving = false
const listeners = new Set<() => void>()

function set(next: Session) {
  session = next
  listeners.forEach((notify) => notify())
}

function apply(user: { id: string; email?: string } | undefined) {
  if (!user) {
    if (session.status === 'signed-in' && !leaving) notice = EXPIRED_NOTICE
    set({ status: 'signed-out', notice })
    notice = null
    leaving = false
    return
  }
  const email = user.email ?? ''
  // Token refreshes fire the same event; keep the reference so screens do not re-render.
  if (session.status === 'signed-in' && session.userId === user.id && session.email === email) return
  forgetIdentityToken()
  notice = null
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

// Local scope: signing out here must not end the session on the user's other device.
export async function signOut(): Promise<void> {
  leaving = true
  await supabase.auth.signOut({ scope: 'local' })
}

// The server no longer accepts this account: back to the login form, with the reason.
export async function expireSession(): Promise<void> {
  await supabase.auth.signOut({ scope: 'local' })
}
