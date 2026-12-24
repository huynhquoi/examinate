import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json, UUID_RE } from './http.ts'
import { getRequestUserId } from './request-user.ts'

export type IdentityResult = { ok: true; studentId: string; fullName: string } | { ok: false }

// Generic 403 for foreign or invalid identity; never delete the token or reveal why.
export const rejectIdentity = () =>
  json(
    { error: 'invalid_identity', message: 'Không xác định được học sinh. Vào lại để tiếp tục.' },
    403,
  )

async function identityOfAccount(supabase: SupabaseClient, userId: string): Promise<IdentityResult> {
  const [profile, student] = await Promise.all([
    supabase.from('profiles').select('is_disabled').eq('user_id', userId).maybeSingle(),
    supabase.from('students').select('id, full_name').eq('user_id', userId).maybeSingle(),
  ])
  if (profile.error || student.error) {
    console.error(`resolveIdentity: loi ${profile.error?.code ?? student.error?.code ?? '?'}`)
    return { ok: false }
  }
  if (!profile.data || profile.data.is_disabled || !student.data) return { ok: false }
  return { ok: true, studentId: student.data.id, fullName: student.data.full_name }
}

// The only source of studentId; never read it from the request body.
export async function resolveIdentity(
  supabase: SupabaseClient,
  req: Request,
  legacyToken: unknown,
): Promise<IdentityResult> {
  // A signed-in account never falls back to the legacy token, or a disabled account could still get in.
  const userId = await getRequestUserId(supabase, req)
  if (userId === undefined) return identityOfLegacyToken(supabase, legacyToken)
  return userId === null ? { ok: false } : identityOfAccount(supabase, userId)
}

async function identityOfLegacyToken(supabase: SupabaseClient, token: unknown): Promise<IdentityResult> {
  if (typeof token !== 'string' || !UUID_RE.test(token)) return { ok: false }

  const { data: row, error } = await supabase
    .from('practice_identity_tokens')
    .select('student_id')
    .eq('token', token)
    .maybeSingle()
  if (error || !row) return { ok: false }

  const { data: student, error: studentError } = await supabase
    .from('students')
    .select('full_name')
    .eq('id', row.student_id)
    .maybeSingle()
  if (studentError || !student) return { ok: false }

  const { error: touchError } = await supabase
    .from('practice_identity_tokens')
    .update({ last_seen_at: new Date().toISOString() })
    .eq('token', token)
  if (touchError) {
    console.error(`resolveIdentity: cap nhat last_seen_at loi ${touchError.code ?? '?'}`)
  }

  return { ok: true, studentId: row.student_id, fullName: student.full_name }
}
