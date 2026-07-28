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

let failed = 0
for (const c of cases) {
  let threw = false
  try {
    assertClientSafeKey(c.key)
  } catch {
    threw = true
  }
  const ok = threw === c.shouldThrow
  if (!ok) failed++
  console.log(
    `  ${ok ? 'PASS' : 'FAIL'}  ${c.name.padEnd(34)} ${threw ? 'CHẶN' : 'cho qua'}` +
      `${ok ? '' : `  ← đáng ra phải ${c.shouldThrow ? 'CHẶN' : 'cho qua'}`}`,
  )
}

console.log(
  failed
    ? `\n✗ ${failed}/${cases.length} case FAIL`
    : `\n✓ ${cases.length}/${cases.length} case đúng`,
)
process.exit(failed ? 1 : 0)
