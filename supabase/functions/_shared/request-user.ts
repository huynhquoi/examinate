import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

// supabase-js sends the anon key as Bearer when signed out; only a user token carries `sub`.
function hasSubject(jwt: string): boolean {
  try {
    const payload = jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return typeof JSON.parse(atob(payload)).sub === 'string'
  } catch {
    return false
  }
}

export type RequestUser = { userId: string | null; unavailable: boolean }

export async function getRequestUser(admin: SupabaseClient, req: Request): Promise<RequestUser> {
  const jwt = /^Bearer\s+(\S+)$/i.exec(req.headers.get('Authorization') ?? '')?.[1]
  if (!jwt || !hasSubject(jwt)) return { userId: null, unavailable: false }
  // getUser asks Auth to verify the signature and the session; the decoded payload is never trusted.
  const { data, error } = await admin.auth.getUser(jwt)
  if (data.user) return { userId: data.user.id, unavailable: false }
  // Auth being down is not a verdict on the token; clients sign out on 401/403.
  const status = error?.status ?? 0
  return { userId: null, unavailable: status === 0 || status === 429 || status >= 500 }
}
