import { createHash } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'
import { clearJoinFailures } from './lib/join-throttle-fixtures.ts'

const env = readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})
const h = makeHarness()
const check = h.want

const JOIN = `${env.apiUrl}/functions/v1/practice-join`
// Seeded by supabase/seed.sql.
const ROSTER_NAME = 'Nguyễn Văn A'
const WRONG_NAME = 'Khong Co Ai Ten Nay'
const CLIENT_MAX = 8
const GLOBAL_MAX = 20

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString()

async function join(name: string, ip: string): Promise<{ status: number; error?: string }> {
  const res = await fetch(JOIN, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': ip },
    body: JSON.stringify({ name }),
  })
  const body = (await res.json().catch(() => null)) as { error?: string } | null
  return { status: res.status, error: body?.error }
}

async function rows(): Promise<{ id: string; client_key: string }[]> {
  const { data, error } = await admin.from('practice_join_failures').select('id, client_key')
  if (error) throw new Error(error.message)
  return (data ?? []) as { id: string; client_key: string }[]
}

async function seed(list: { client_key: string; created_at: string }[]): Promise<void> {
  const { error } = await admin.from('practice_join_failures').insert(list)
  if (error) throw new Error(error.message)
}

const seedMany = (n: number, prefix: string, created_at: string) =>
  seed(Array.from({ length: n }, (_, i) => ({ client_key: `${prefix}-${i}`, created_at })))

try {
  console.log(`\n══ 1) Một client sai ${CLIENT_MAX} lần → lần kế tiếp bị 429, kể cả gõ ĐÚNG tên ══`)
  await clearJoinFailures(admin)
  for (let i = 1; i <= CLIENT_MAX; i++) {
    const r = await join(WRONG_NAME, '203.0.113.7')
    check(r.status === 404 && r.error === 'name_not_in_roster', `lần sai ${i} → 404`, `${r.status} ${r.error}`)
  }
  const locked = await join(ROSTER_NAME, '203.0.113.7')
  check(locked.status === 429 && locked.error === 'join_throttled', 'tên đúng khi đang bị chặn → 429', `${locked.status} ${locked.error}`)
  check((await rows()).length === CLIENT_MAX, 'lượt bị 429 không ghi thêm hàng', String((await rows()).length))

  console.log('\n══ 2) Client khác vào được; lượt thành công không để lại hàng ══')
  const other = await join(ROSTER_NAME, '203.0.113.8')
  check(other.status === 200, 'IP khác, tên đúng → 200', String(other.status))
  check((await rows()).length === CLIENT_MAX, 'sau lượt thành công vẫn đúng số lần sai cũ', String((await rows()).length))

  console.log('\n══ 3) client_key là hash có khoá, không chứa / không suy ra được từ IP ══')
  const keys = (await rows()).map((r) => r.client_key)
  const plainHash = createHash('sha256').update('203.0.113.7').digest('hex').slice(0, 32)
  check(keys.every((k) => /^[0-9a-f]{32}$/.test(k)), 'client_key là 32 hex')
  check(new Set(keys).size === 1, 'cùng IP → cùng client_key')
  check(keys.every((k) => k !== plainHash && !k.includes('203.0.113')), 'không phải SHA-256 thuần của IP')
  await join(WRONG_NAME, '203.0.113.99')
  check(new Set((await rows()).map((r) => r.client_key)).size === 2, 'IP khác → client_key khác')

  console.log(`\n══ 4) Ngưỡng toàn cục: ${GLOBAL_MAX} lần sai trong 1 giờ → chặn mọi client ══`)
  await clearJoinFailures(admin)
  await seedMany(GLOBAL_MAX, 'seed', minutesAgo(30))
  const global = await join(ROSTER_NAME, '203.0.113.9')
  check(global.status === 429 && global.error === 'join_throttled', 'IP mới, tên đúng → 429', `${global.status} ${global.error}`)
  check((await rows()).length === GLOBAL_MAX, 'lượt bị chặn không kéo dài khoá', String((await rows()).length))

  console.log('\n══ 5) Lần sai ngoài cửa sổ 1 giờ không tính ══')
  await clearJoinFailures(admin)
  for (let i = 0; i < CLIENT_MAX; i++) await join(WRONG_NAME, '203.0.113.10')
  const own = await rows()
  await clearJoinFailures(admin)
  await seed(own.map((r) => ({ client_key: r.client_key, created_at: minutesAgo(61) })))
  await seedMany(GLOBAL_MAX, 'old', minutesAgo(61))
  const fresh = await join(ROSTER_NAME, '203.0.113.10')
  check(fresh.status === 200, 'lần sai cũ hơn 1 giờ (theo client + toàn cục) → 200', String(fresh.status))

  console.log('\n══ 6) Mỗi lượt thử dọn hàng quá 24h ══')
  await clearJoinFailures(admin)
  await seed([{ client_key: 'stale', created_at: minutesAgo(25 * 60) }])
  await join(ROSTER_NAME, '203.0.113.11')
  check((await rows()).length === 0, 'hàng 25h tuổi bị xoá, lượt thành công không để lại hàng')

  console.log('\n══ 7) Input rác bị chặn trước DB nên không bị đếm ══')
  for (const name of ['', '   ', 'x'.repeat(500)]) await join(name, '203.0.113.12')
  check((await rows()).length === 0, 'tên rỗng / quá dài không ghi lần sai', String((await rows()).length))

  console.log(`\n══ 8) 30 request song song từ 30 IP → không quá ${GLOBAL_MAX} lượt lọt tới roster ══`)
  await clearJoinFailures(admin)
  const burst = await Promise.all(Array.from({ length: 30 }, (_, i) => join(WRONG_NAME, `198.51.100.${i + 1}`)))
  const reached = burst.filter((r) => r.status === 404).length
  const blocked = burst.filter((r) => r.status === 429).length
  check(reached <= GLOBAL_MAX && reached > 0, `lọt tới roster ≤ ${GLOBAL_MAX}`, String(reached))
  check(reached + blocked === 30, 'mọi request còn lại đều 429', `${reached} + ${blocked}`)
  check((await rows()).length === reached, 'số hàng = số lần sai thật', String((await rows()).length))

  check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
} finally {
  await clearJoinFailures(admin)
}

process.exit(h.summary('practice-join chặn dò tên theo client và toàn cục'))
