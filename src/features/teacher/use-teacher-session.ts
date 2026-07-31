/**
 * Session của GV. CHỈ GV có tài khoản Auth (CLAUDE.md §4).
 *
 * Học sinh không đi qua đây — đường của học sinh là token trong body, không có
 * session, không có cookie. Nên hook này chỉ tồn tại trong subtree `/teacher`.
 */
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase-client'

export type TeacherSession =
  /** Chưa biết — đang đọc session từ storage. KHÔNG được coi là chưa đăng nhập. */
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'signed-in'; email: string; userId: string }

export function useTeacherSession(): TeacherSession {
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

    // `getSession` đọc từ localStorage nên nhanh, nhưng vẫn là async — phải có
    // trạng thái `loading` để guard không đá GV ra login khi session còn đang đọc.
    void supabase.auth.getSession().then(({ data }) => apply(data.session?.user))

    // Bắt cả đăng xuất ở tab khác và token refresh thất bại.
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
