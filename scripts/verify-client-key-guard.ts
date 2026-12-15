import { assertClientSafeKey } from '../src/lib/assert-client-safe-key.ts'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const b64url = (obj: unknown) => Buffer.from(JSON.stringify(obj)).toString('base64url')

function makeJwt(role: string): string {
  const header = b64url({ alg: 'HS256', typ: 'JWT' })
  const payload = b64url({ iss: 'supabase-demo', role, exp: 1983812996 })
  const signature = Buffer.from(`sig-${role}-test-only`).toString('base64url')
  return `${header}.${payload}.${signature}`
}

const makeNewFormatKey = (kind: 'secret' | 'publishable') =>
  `sb_${kind}_` + 'AbCdEf0123456789XyZwVuTs'

type Case = { name: string; key: string; shouldThrow: boolean }

const cases: Case[] = [
  { name: 'anon JWT', key: makeJwt('anon'), shouldThrow: false },
  { name: 'authenticated JWT', key: makeJwt('authenticated'), shouldThrow: false },
  { name: 'service_role JWT', key: makeJwt('service_role'), shouldThrow: true },
  { name: 'publishable key (định dạng mới)', key: makeNewFormatKey('publishable'), shouldThrow: false },
  { name: 'secret key (định dạng mới)', key: makeNewFormatKey('secret'), shouldThrow: true },
  { name: 'chuỗi rác, không phải JWT', key: 'khong-phai-jwt', shouldThrow: false },
  { name: 'JWT payload không decode được', key: 'eyJhbGciOiJIUzI1NiJ9.@@@@@@@@.xx', shouldThrow: false },
  { name: 'chuỗi rỗng', key: '', shouldThrow: false },
]

const h = makeHarness()

for (const c of cases) {
  let threw = false
  try {
    assertClientSafeKey(c.key)
  } catch {
    threw = true
  }
  h.want(
    threw === c.shouldThrow,
    `${c.name.padEnd(34)} ${threw ? 'CHẶN' : 'cho qua'}`,
    threw === c.shouldThrow ? '' : `đáng ra phải ${c.shouldThrow ? 'CHẶN' : 'cho qua'}`,
  )
}

console.log('\n══ call site trong supabase-client.ts ══')
{
  const src = readFileSync(
    join(import.meta.dirname, '..', 'src', 'lib', 'supabase-client.ts'),
    'utf8',
  )
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

  const callAt = code.indexOf('assertClientSafeKey(key)')
  const createAt = code.indexOf('createClient(')
  h.want(callAt !== -1, 'supabase-client.ts CÓ gọi assertClientSafeKey(key)')
  h.want(
    callAt !== -1 && createAt !== -1 && callAt < createAt,
    'gọi TRƯỚC createClient (chặn được thì phải chặn trước khi client tồn tại)',
    `assert @${callAt}, createClient @${createAt}`,
  )
  h.want(/export const supabase/.test(code), 'ĐỐI CHỨNG: đọc được đúng file (có export supabase)')
}

console.log('\n══ src/ không đụng tới env media S3 ══')
{
  const srcDir = join(import.meta.dirname, '..', 'src')
  const files = readdirSync(srcDir, { recursive: true, encoding: 'utf8' }).filter((f) => /\.(ts|tsx)$/.test(f))
  // MEDIA_S3_* holds the S3 secret; VITE_MEDIA_ORIGIN is for the CSP in vite.config.ts only.
  const hits = files.filter((f) => /MEDIA_S3|VITE_MEDIA/.test(readFileSync(join(srcDir, f), 'utf8')))
  h.want(files.length > 50, 'ĐỐI CHỨNG: quét được cây src/', String(files.length))
  h.want(hits.length === 0, 'không file nào trong src/ nhắc MEDIA_S3 hay VITE_MEDIA', hits.join(', '))
}

console.log('\n══ harness tự kiểm ══')
h.want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary(`${cases.length} case + call site + src/ sạch env media`))
