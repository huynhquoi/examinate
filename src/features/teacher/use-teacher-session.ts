import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase-client'

export type TeacherSession =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'signed-in'; email: string; userId: string }

export function useTeacherSession(): TeacherSession {
  // Start as 'loading' so the auth guard does not bounce the teacher to login while the session is read.
  const [session, setSession] = useState<TeacherSession>({ status: 'loading' })

  useEffect(() => {
    let alive = true

    const apply = (user: { id: string; email?: string } | null | undefined) => {
      if (!alive) return
      setSession(
        user
          ? { status: 'signed-in', email: user.email ?? '', userId: user.id }
          : { status: 'signed-out' },
      )
    }

    void supabase.auth.getSession().then(({ data }) => apply(data.session?.user))

    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => apply(s?.user))

    return () => {
      alive = false
      sub.subscription.unsubscribe()
    }
  }, [])

  return session
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut()
}
