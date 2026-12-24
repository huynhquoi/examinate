import { useEffect, useState } from 'react'
import { hasStoredSupabaseSession } from './teacher-session-hint'

// Students never download supabase-js: it is only imported once a stored auth key hints at a teacher session.
export function useTeacherToolkitAvailable(): boolean {
  const [available, setAvailable] = useState(false)

  useEffect(() => {
    let alive = true
    if (!hasStoredSupabaseSession(window.localStorage)) return
    void import('@/lib/supabase-client')
      .then(({ supabase }) => supabase.auth.getSession())
      .then(({ data }) => {
        if (alive && data.session !== null) setAvailable(true)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  return available
}
