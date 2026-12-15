import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

const TABLE = 'practice_join_failures'
// Per-client cap stays below the global one so a single client cannot lock the whole class out alone.
const CLIENT_LIMIT = { max: 8, windowMs: 60 * 60_000 }
// The per-client key comes from x-forwarded-for, which a client may spoof; the global cap is the real bound.
const GLOBAL_LIMIT = { max: 20, windowMs: 60 * 60_000 }
const RETENTION_MS = 24 * 60 * 60_000

const encoder = new TextEncoder()
const since = (ms: number) => new Date(Date.now() - ms).toISOString()

// Keyed hash: a plain SHA-256 of an IPv4 address is reversible by brute force over 2^32 values.
export async function clientKeyOf(req: Request): Promise<string> {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  const secret = encoder.encode(Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '')
  const key = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const mac = await crypto.subtle.sign('HMAC', key, encoder.encode(ip))
  return Array.from(new Uint8Array(mac).slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('')
}

export async function releaseAttempt(admin: SupabaseClient, id: string): Promise<void> {
  const { error } = await admin.from(TABLE).delete().eq('id', id)
  if (error) console.error(`practice-join: xoa luot thu that bai ${error.code ?? '?'}`)
}

// Insert first, then count including our own row: concurrent requests cannot all slip under the cap.
export async function claimAttempt(
  admin: SupabaseClient,
  clientKey: string,
): Promise<{ id: string; throttled: boolean }> {
  const { data, error } = await admin.from(TABLE).insert({ client_key: clientKey }).select('id').single()
  if (error || !data) throw new Error(`practice-join: ghi luot thu loi ${error?.code ?? '?'}`)
  const id = (data as { id: string }).id

  const [client, all, purge] = await Promise.all([
    admin
      .from(TABLE)
      .select('id', { count: 'exact', head: true })
      .eq('client_key', clientKey)
      .gte('created_at', since(CLIENT_LIMIT.windowMs)),
    admin.from(TABLE).select('id', { count: 'exact', head: true }).gte('created_at', since(GLOBAL_LIMIT.windowMs)),
    admin.from(TABLE).delete().lt('created_at', since(RETENTION_MS)),
  ])
  if (purge.error) console.error(`practice-join: don hang cu that bai ${purge.error.code ?? '?'}`)
  const failed = client.error ?? all.error
  if (failed) {
    await releaseAttempt(admin, id)
    throw new Error(`practice-join: dem luot thu loi ${failed.code ?? '?'}`)
  }

  const throttled = (client.count ?? 0) > CLIENT_LIMIT.max || (all.count ?? 0) > GLOBAL_LIMIT.max
  // A blocked attempt never reaches the roster lookup, so it is not a guess and must not extend the lock.
  if (throttled) await releaseAttempt(admin, id)
  return { id, throttled }
}
