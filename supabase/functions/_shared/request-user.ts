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

// undefined = no user token sent; null = a user token was sent but Auth rejects it.
export async function getRequestUserId(admin: SupabaseClient, req: Request): Promise<string | null | undefined> {
  const jwt = /^Bearer\s+(\S+)$/i.exec(req.headers.get('Authorization') ?? '')?.[1]
  if (!jwt || !hasSubject(jwt)) return undefined
  // getUser asks Auth to verify the signature and the session; the decoded payload is never trusted.
  const { data } = await admin.auth.getUser(jwt)
  return data.user?.id ?? null
}
