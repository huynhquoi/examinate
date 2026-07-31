/**
 * Kiểm guard `assertClientSafeKey` — hàng rào duy nhất chặn service_role key vào
 * bundle frontend (CLAUDE.md NEVER #7).
 *
 * Test cả hai chiều: chặn đúng, và KHÔNG chặn oan. Một guard chặn hết mọi thứ
 * thì vô dụng ngang guard không chặn gì.
 *
 * LƯU Ý VỀ CÁCH VIẾT: mọi key ở đây được SINH TẠI RUNTIME, không hardcode.
 * Lý do: chuỗi hình-dạng-secret trong source bị chính hook gitleaks của dự án
 * chặn — và cách thoát ĐÚNG là không viết chúng ra, chứ không phải allowlist
 * file này. Allowlist là mở một lỗ: sau này ai dán key thật vào đúng file được
 * allowlist sẽ lọt qua mà không ai biết.
 *
 * Guard chỉ đọc `payload.role`, nên JWT tổng hợp đi qua đúng code path như key
 * thật do Supabase phát ra.
 */
import { assertClientSafeKey } from '../src/lib/assert-client-safe-key.ts'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const b64url = (obj: unknown) => Buffer.from(JSON.stringify(obj)).toString('base64url')

/** Dựng JWT đúng cấu trúc Supabase phát ra, với `role` chỉ định. */
function makeJwt(role: string): string {
  const header = b64url({ alg: 'HS256', typ: 'JWT' })
  const payload = b64url({ iss: 'supabase-demo', role, exp: 1983812996 })
  // Signature không cần hợp lệ — guard đọc payload, không verify chữ ký.
  const signature = Buffer.from(`sig-${role}-test-only`).toString('base64url')
  return `${header}.${payload}.${signature}`
}

/** Nối chuỗi để prefix không xuất hiện liền mạch trong source. */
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

// ── Hàm đúng mà KHÔNG AI GỌI thì chẳng chặn được gì (finding M14) ────────────
//
// Phần trên chỉ test hàm thuần. Cả NEVER #7 lại nằm ở CALL SITE: nếu ai đó xoá
// dòng `assertClientSafeKey(key)` trong `supabase-client.ts` — hoặc chuyển nó
// xuống SAU `createClient` — thì mọi case trên vẫn xanh trong khi service_role
// key đi thẳng vào bundle trình duyệt.
console.log('\n══ call site trong supabase-client.ts ══')
{
  const src = readFileSync(
    join(import.meta.dirname, '..', 'src', 'lib', 'supabase-client.ts'),
    'utf8',
  )
  // Bỏ comment trước khi grep: comment giải thích tên hàm sẽ khớp và báo PASS oan.
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

  const callAt = code.indexOf('assertClientSafeKey(key)')
  const createAt = code.indexOf('createClient(')
  h.want(callAt !== -1, 'supabase-client.ts CÓ gọi assertClientSafeKey(key)')
  h.want(
    callAt !== -1 && createAt !== -1 && callAt < createAt,
    'gọi TRƯỚC createClient (chặn được thì phải chặn trước khi client tồn tại)',
    `assert @${callAt}, createClient @${createAt}`,
  )
  // ĐỐI CHỨNG: phép grep trên đọc được code thật, không phải chuỗi rỗng.
  h.want(/export const supabase/.test(code), 'ĐỐI CHỨNG: đọc được đúng file (có export supabase)')
}

console.log('\n══ harness tự kiểm ══')
h.want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary(`${cases.length} case + call site đúng`))
