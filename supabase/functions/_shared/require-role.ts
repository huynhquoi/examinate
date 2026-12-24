import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json, serviceUnavailable } from './http.ts'
import { getRequestUser } from './request-user.ts'

export type AppRole = 'admin' | 'teacher' | 'student'

export type RoleGate =
  | { ok: true; userId: string; role: AppRole; admin: SupabaseClient; asUser: SupabaseClient }
  | { ok: false; response: Response }

export async function requireRole(req: Request, allowed: readonly AppRole[]): Promise<RoleGate> {
  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  )

  const { userId, unavailable } = await getRequestUser(admin, req)
  if (unavailable) return { ok: false, response: serviceUnavailable() }
  if (!userId) {
    return { ok: false, response: json({ error: 'unauthorized', message: 'Cần đăng nhập.' }, 401) }
  }

  // Role comes from the DB on every request, never from the token, user_metadata or the body.
  const { data, error } = await admin
    .from('profiles')
    .select('role, is_disabled')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) {
    console.error(`requireRole: đọc profiles lỗi ${error.code ?? '?'}`)
    return { ok: false, response: json({ error: 'server_error' }, 500) }
  }

  // One 403 for no profile, disabled and wrong role, so the caller cannot tell them apart.
  if (!data || data.is_disabled || !allowed.includes(data.role as AppRole)) {
    return {
      ok: false,
      response: json({ error: 'forbidden', message: 'Tài khoản không có quyền thực hiện việc này.' }, 403),
    }
  }

  // Runs as the caller, so RLS and can_view_student() decide what they may see.
  const asUser = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
    auth: { persistSession: false },
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  })
  return { ok: true, userId, role: data.role as AppRole, admin, asUser }
}
