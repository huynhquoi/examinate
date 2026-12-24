import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase-client'

export type AppRole = 'admin' | 'teacher' | 'student'

export type AccountRole =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; role: AppRole | null }

export function useAccountRole(userId: string | null): AccountRole {
  const [result, setResult] = useState<{ userId: string; value: AccountRole } | null>(null)

  useEffect(() => {
    if (userId === null) return
    let alive = true

    const load = async (): Promise<AccountRole> => {
      const { data, error } = await supabase
        .from('profiles')
        .select('role, is_disabled')
        .eq('user_id', userId)
        .maybeSingle()
      if (error) return { status: 'error' }
      return { status: 'ready', role: data && !data.is_disabled ? (data.role as AppRole) : null }
    }

    load().then(
      (value) => alive && setResult({ userId, value }),
      () => alive && setResult({ userId, value: { status: 'error' } }),
    )

    return () => {
      alive = false
    }
  }, [userId])

  // A role loaded for the previous account must never apply to the current one.
  return result !== null && result.userId === userId ? result.value : { status: 'loading' }
}
