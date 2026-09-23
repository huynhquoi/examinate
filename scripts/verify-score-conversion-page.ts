/**
 * Test Edge Function `score-conversion` — trang GV xem/sửa bảng quy đổi.
 *
 * Bốn thứ file này bảo vệ:
 *   1. KHÔNG có JWT → không đọc, không ghi (bảng deny-all với anon/authenticated)
 *   2. `read` trả đủ 202 dòng, và trả ĐÚNG số đang nằm trong DB
 *   3. `save` chạy ĐÚNG validator mà importer CSV chạy — bảng hỏng thì KHÔNG ghi gì
 *   4. `save` hợp lệ → ghi đủ N dòng, trả `{ ok: true, saved: N }`
 *
 * Phase 01 đã bỏ `remap_scaled_scores`: bảng lượt thi thử cũ (nơi có điểm ĐÃ CHẤM
 * cần tính lại khi sửa bảng quy đổi) đã bị drop. Luyện tập chấm ngay lúc nộp
 * (`grade_practice_attempt`) và giữ nguyên điểm đó — sửa bảng quy đổi sau này
 * KHÔNG chấm lại lịch sử cũ (xem comment đầu `score-conversion/index.ts`). Vì
 * vậy suite này không còn cần dựng đề/attempt để kiểm "chấm lại".
 *
 * Chạy: npm run verify:score-conversion-page
 */
import { createClient } from '@supabase/supabase-js'
import { cleanupScoreConversion, snapshotScoreConversion } from './lib/grading-fixtures.ts'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'
import type { ScoreRow } from '../src/lib/validate-score-conversion.ts'

const env = readLocalSupabaseEnv()
const FN = `${env.apiUrl}/functions/v1/score-conversion`
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const h = makeHarness()
const check = h.want

async function signIn(email: string, password: string): Promise<string> {
  const client = createClient(env.apiUrl, env.anonKey, { auth: { persistSession: false } })
  const { data, error } = await client.auth.signInWithPassword({ email, password })
  if (error || !data.session) throw new Error(`đăng nhập ${email}: ${error?.message}`)
  return data.session.access_token
}

type ReadJson = { rows?: ScoreRow[]; issues?: string[] }
type SaveJson = { ok?: boolean; saved?: number; issues?: string[]; message?: string }

async function call(action: string, token: string | null, body?: unknown) {
  const res = await fetch(`${FN}?action=${action}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: env.anonKey,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body ?? {}),
  })
  const json = (await res.json().catch(() => null)) as SaveJson | ReadJson | null
  return { status: res.status, json }
}

/** Bảng hợp lệ: phi tuyến (qua được phép kiểm NEVER #9), neo đúng hai đầu. */
function validTable(bump = 0): ScoreRow[] {
  const rows: ScoreRow[] = []
  for (const section of ['listening', 'reading'] as const) {
    for (let raw = 0; raw <= 100; raw++) {
      const base = 5 + Math.round(490 * Math.pow(raw / 100, 1.3))
      const scaled = raw === 0 ? 5 : raw === 100 ? 495 : Math.min(494, base + bump)
      rows.push({ section, raw_correct: raw, scaled })
    }
  }
  return rows
}

const token = await signIn('gv@examinate.local', 'examinate-dev')
const scoresBefore = await snapshotScoreConversion(admin)

try {
  // ── 1. Không có JWT ────────────────────────────────────────────────────────
  console.log('\n══ không có JWT ══')
  {
    const r = await call('read', null)
    check(r.status === 401, 'read không token → 401', String(r.status))
    const w = await call('save', null, { rows: validTable() })
    check(w.status === 401, 'save không token → 401', String(w.status))
    const junk = await call('read', 'rac.rac.rac')
    check(junk.status === 401, 'token rác → 401', String(junk.status))
  }

  // ── 2. read trả đúng thứ trong DB ──────────────────────────────────────────
  console.log('\n══ read ══')
  {
    await cleanupScoreConversion(admin, validTable())
    const r = await call('read', token)
    check(r.status === 200, 'trả 200', String(r.status))
    check((r.json as ReadJson)?.rows?.length === 202, 'đủ 202 dòng', String((r.json as ReadJson)?.rows?.length))
    check((r.json as ReadJson)?.issues?.length === 0, 'bảng hợp lệ → không lỗi', JSON.stringify(r.json?.issues))

    const l50 = ((r.json as ReadJson)?.rows ?? []).find(
      (x: ScoreRow) => x.section === 'listening' && x.raw_correct === 50,
    )
    const want = validTable().find((x) => x.section === 'listening' && x.raw_correct === 50)
    check(l50?.scaled === want?.scaled, 'trả ĐÚNG số đang nằm trong DB', `${l50?.scaled}`)
  }

  // ── 3. save từ chối bảng hỏng, và KHÔNG ghi gì ─────────────────────────────
  console.log('\n══ save: bảng hỏng ══')
  {
    const before = await snapshotScoreConversion(admin)

    const notMonotone = validTable()
    const i = notMonotone.findIndex((x) => x.section === 'reading' && x.raw_correct === 50)
    notMonotone[i] = { ...notMonotone[i], scaled: 5 } // tụt hẳn xuống đáy
    const r1 = await call('save', token, { rows: notMonotone })
    check(r1.status === 400, 'bảng KHÔNG đơn điệu → 400', String(r1.status))
    check(
      (r1.json?.issues ?? []).some((x: string) => x.includes('KHÔNG ĐƠN ĐIỆU')),
      'nói rõ vì sao',
      (r1.json?.issues ?? [])[0] ?? '',
    )

    const linear = validTable().map((x) => ({
      ...x,
      scaled: x.raw_correct === 0 ? 5 : x.raw_correct * 5,
    }))
    const r2 = await call('save', token, { rows: linear })
    check(r2.status === 400, 'bảng TUYẾN TÍNH raw×5 → 400 (NEVER #9)', String(r2.status))

    const short = validTable().slice(0, 100)
    const r3 = await call('save', token, { rows: short })
    check(r3.status === 400, 'thiếu dòng → 400', String(r3.status))

    const after = await snapshotScoreConversion(admin)
    check(
      JSON.stringify(before) === JSON.stringify(after),
      'ba lần từ chối → bảng trong DB KHÔNG đổi một ô nào',
      `${after.length} dòng`,
    )
  }

  // ── 4. save hợp lệ → ghi đủ, trả { ok, saved } ─────────────────────────────
  console.log('\n══ save: bảng hợp lệ ══')
  {
    const r = await call('save', token, { rows: validTable(3) })
    check(r.status === 200, 'lưu bảng mới → 200', String(r.status))
    check((r.json as SaveJson)?.ok === true, 'ok: true', JSON.stringify(r.json))
    check((r.json as SaveJson)?.saved === 202, 'ghi 202 dòng', String((r.json as SaveJson)?.saved))
    check(!('regraded' in (r.json ?? {})), 'KHÔNG còn field regraded (phase 01 bỏ remap)')

    const after = await snapshotScoreConversion(admin)
    const l50After = after.find((x) => x.section === 'listening' && x.raw_correct === 50)
    const expected = validTable(3).find((x) => x.section === 'listening' && x.raw_correct === 50)
    check(l50After?.scaled === expected?.scaled, 'DB thật sự mang bảng mới', String(l50After?.scaled))
  }

  console.log('\n══ harness tự kiểm ══')
  check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
} finally {
  await cleanupScoreConversion(admin, scoresBefore)
}

process.exit(h.summary('score-conversion: xem và sửa bảng quy đổi đúng'))
