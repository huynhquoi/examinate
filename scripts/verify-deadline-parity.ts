/**
 * Deadline tính bằng TS và tính bằng SQL PHẢI ra CÙNG MỘT MỐC.
 *
 * ─── VÌ SAO SUITE NÀY TỒN TẠI ──────────────────────────────────────────────
 *
 * Cùng một công thức deadline sống ở hai ngôn ngữ, và không bỏ được bên nào:
 *   · `attempt-state.ts` (TS) — client phải vẽ đồng hồ mà không round-trip server
 *   · `attempt_deadlines` (SQL) — `grade_attempt` là plpgsql, phải clamp trong DB
 *
 * Lệch nhau nghĩa là: đồng hồ học sinh hết ở một mốc, còn máy chấm cắt ở mốc khác.
 * Học sinh trả lời đúng giờ theo đồng hồ mình thấy mà câu đó không được tính —
 * hoặc ngược lại. Sai IM LẶNG, cho cả lớp, và không có gì đối chiếu được.
 *
 * Đây là suite duy nhất buộc hai bản phải khớp. Sửa công thức một bên mà quên bên
 * kia thì nó đỏ.
 *
 * Hai bên đọc CÙNG một hàng DB (không phải cùng một hằng số chép tay) — nên nó so
 * đúng cái cần so: hai phép TÍNH, không phải hai bản input.
 *
 * Chạy: npm run verify:deadline-parity
 */
import { createClient } from '@supabase/supabase-js'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'
import { buildAttempt, buildExam, cleanupAttempt, cleanupExam, getTeacherId } from './lib/exam-fixtures.ts'
import { setAttemptTiming, sqlDeadlines } from './lib/grading-fixtures.ts'
import {
  computeAttemptState,
  type AttemptTiming,
} from '../supabase/functions/_shared/attempt-state.ts'

const env = readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const h = makeHarness()
const check = h.want

const teacherId = await getTeacherId(admin)
const exam = await buildExam(admin, teacherId, '[PARITY] Đề so deadline', 2)

/** Hai mốc coi là khớp nếu lệch < 1s (ISO của Postgres có microsecond). */
const sameInstant = (a: string | null, b: string | null): boolean => {
  if (a === null || b === null) return a === b
  return Math.abs(new Date(a).getTime() - new Date(b).getTime()) < 1000
}

/**
 * Đọc hàng attempt thật, đưa CÙNG dữ liệu đó vào hai phép tính, rồi so.
 */
async function compareCase(
  label: string,
  timing: {
    listeningStartedAt?: Date | null
    readingStartedAt?: Date | null
    stallCreditSeconds?: number
  },
) {
  const a = await buildAttempt(admin, teacherId, exam.examId, 60)
  await setAttemptTiming(admin, a.attemptId, timing)

  const { data: row } = await admin
    .from('exam_attempts')
    .select('status, expires_at, listening_started_at, reading_started_at, stall_credit_seconds')
    .eq('id', a.attemptId)
    .single()

  const ts = computeAttemptState(
    row as unknown as AttemptTiming,
    { duration_listening: 2700, duration_reading: 4500 },
    new Date(),
  )
  const sql = await sqlDeadlines(admin, a.attemptId)

  check(
    sameInstant(ts.listeningDeadline, sql.listening_deadline),
    `${label} — Listening khớp`,
    `TS=${ts.listeningDeadline} · SQL=${sql.listening_deadline}`,
  )
  check(
    sameInstant(ts.readingDeadline, sql.reading_deadline),
    `${label} — Reading khớp`,
    `TS=${ts.readingDeadline} · SQL=${sql.reading_deadline}`,
  )

  await cleanupAttempt(admin, a)
  return { ts, sql }
}

const ago = (s: number) => new Date(Date.now() - s * 1000)

console.log('\n══ TS vs SQL: cùng input, phải cùng deadline ══')
await compareCase('Reading-only (đề chưa có audio)', {
  listeningStartedAt: null,
  readingStartedAt: ago(60),
})
await compareCase('đang trong Listening', {
  listeningStartedAt: ago(60),
  readingStartedAt: null,
})
await compareCase('đã qua cả hai section', {
  listeningStartedAt: ago(3000),
  readingStartedAt: ago(200),
})
await compareCase('hết giờ Reading', {
  listeningStartedAt: ago(9000),
  readingStartedAt: ago(6000),
})
await compareCase('chưa bắt đầu gì', {
  listeningStartedAt: null,
  readingStartedAt: null,
})

console.log('\n══ stall credit: chỉ nới Listening, KHÔNG nới Reading ══')
{
  const zero = await compareCase('stall = 0', {
    listeningStartedAt: ago(60),
    readingStartedAt: ago(30),
    stallCreditSeconds: 0,
  })
  const capped = await compareCase('stall = 180 (cap)', {
    listeningStartedAt: ago(60),
    readingStartedAt: ago(30),
    stallCreditSeconds: 180,
  })

  // Không chỉ "hai bên khớp nhau" — còn phải khớp ĐÚNG CÁCH.
  // Bằng chứng credit thật sự được áp: deadline Listening phải lùi ra đúng 180s.
  const shift =
    new Date(capped.sql.listening_deadline!).getTime() -
    new Date(zero.sql.listening_deadline!).getTime()
  check(
    Math.abs(shift - 180_000) < 1500,
    'SQL: stall 180 đẩy deadline Listening ra đúng 180s',
    `lệch ${Math.round(shift / 1000)}s`,
  )

  // ĐỐI CHỨNG: Reading KHÔNG được nhích. Mạng chập chờn làm mất giây NGHE,
  // không làm mất giây ĐỌC (§6). Thiếu phép thử này thì một lỗi cộng credit vào
  // cả hai section sẽ vẫn "khớp hai bên" và vẫn xanh.
  const readingShift =
    new Date(capped.sql.reading_deadline!).getTime() -
    new Date(zero.sql.reading_deadline!).getTime()
  check(
    Math.abs(readingShift) < 1500,
    'ĐỐI CHỨNG: deadline Reading KHÔNG bị stall credit nới',
    `lệch ${Math.round(readingShift / 1000)}s`,
  )
}

console.log('\n══ harness tự kiểm ══')
check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

await cleanupExam(admin, exam.examId)
process.exit(h.summary('deadline TS ↔ SQL khớp'))
