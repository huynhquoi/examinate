import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json, serviceUnavailable } from './http.ts'
import { getRequestUser } from './request-user.ts'

export type IdentityResult = { ok: true; studentId: string; fullName: string } | { ok: false; response: Response }

// Generic 403 for foreign or invalid identity; never sign the user out or reveal why.
export const rejectIdentity = () =>
  json(
    { error: 'invalid_identity', message: 'Tài khoản không xem được nội dung này.' },
    403,
  )

const denied = (): IdentityResult => ({ ok: false, response: rejectIdentity() })

async function identityOfAccount(supabase: SupabaseClient, userId: string): Promise<IdentityResult> {
  const [profile, student] = await Promise.all([
    supabase.from('profiles').select('is_disabled').eq('user_id', userId).maybeSingle(),
    supabase.from('students').select('id, full_name').eq('user_id', userId).maybeSingle(),
  ])
  if (profile.error || student.error) {
    console.error(`resolveIdentity: loi ${profile.error?.code ?? student.error?.code ?? '?'}`)
    return { ok: false, response: serviceUnavailable() }
  }
  if (!profile.data || profile.data.is_disabled || !student.data) return denied()
  return { ok: true, studentId: student.data.id, fullName: student.data.full_name }
}

// The only source of studentId; never read it from the request body.
export async function resolveIdentity(supabase: SupabaseClient, req: Request): Promise<IdentityResult> {
  const { userId, unavailable } = await getRequestUser(supabase, req)
  if (unavailable) return { ok: false, response: serviceUnavailable() }
  return userId === null ? denied() : identityOfAccount(supabase, userId)
}
