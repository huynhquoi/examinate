/**
 * Test `grade_expired_attempts` (đường cron) + quyền EXECUTE trên hàm chấm điểm.
 *
 * CLAUDE.md §7: "Học sinh sập máy giữa chừng vẫn có điểm cho phần đã sync."
 * Không có cron thì attempt bỏ dở nằm `in_progress` VĨNH VIỄN — không điểm, không
 * xuất hiện ở bảng kết quả, GV không có cách nào biết.
 *
 * CỐ Ý KHÔNG chờ pg_cron thật bắn (5 phút/lần). Gọi thẳng hàm mà cron gọi — đó là
 * thứ có thể sai. Bản thân pg_cron không phải phần việc của dự án này; chỉ kiểm
 * rằng job đã đăng ký đúng.
 *
 * Chạy: npm run verify:grade-cron
 */
import { createClient } from '@supabase/supabase-js'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'
import {
  buildAttempt, buildExam, cleanupAttempt, cleanupExam, getTeacherId,
} from './lib/exam-fixtures.ts'
import {
  addAudioPart,
  cleanupScoreConversion,
  putAnswerAt,
  readAttemptScore,
  seedScoreConversion,
  setAttemptTiming,
  snapshotScoreConversion,
} from './lib/grading-fixtures.ts'

const env = readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const h = makeHarness()
const check = h.want
const sweep = () => admin.rpc('grade_expired_attempts')

const teacherId = await getTeacherId(admin)
const exam = await buildExam(admin, teacherId, '[CRON-TEST] Đề quét', 5)
const qid = (no: number) => exam.byNo.get(no)!

// Reading dài 4500s; hàm cron còn nới thêm biên 5 phút → 5000s CHƯA tới hạn quét.
const EXPIRED_AGO = 4500 + 300 + 120
const IN_TIME_AGO = 60

// Bảng quy đổi có thể đang mang SỐ THẬT (GV đã nạp) — chụp lại trước khi đụng vào,
// và trả lại nguyên trạng trong `finally`. Xoá trắng là làm mất bảng thật.
const scoresBefore = await snapshotScoreConversion(admin)

// ── Bảng quy đổi rỗng: một attempt lỗi KHÔNG được làm sập cả lượt quét ───────
//
// Khối này CỐ Ý làm rỗng bảng. Trước đây nó chỉ cần đứng trước `seedScoreConversion`
// là bảng tự rỗng — đúng vì bảng luôn rỗng. Từ khi có số thật, phải nói ra ý định,
// bằng không sweep chấm được và phép thử xanh giả.
console.log('\n══ chưa nạp score_conversion ══')
try {
  await admin.from('score_conversion').delete().gte('raw_correct', 0)

  const a = await buildAttempt(admin, teacherId, exam.examId, EXPIRED_AGO)
  await putAnswerAt(admin, a.attemptId, qid(101), 'A', new Date())

  const { data, error } = await sweep()
  // Hàm bắt exception từng attempt rồi `raise warning` — lượt quét phải sống sót.
  check(error === null, 'sweep KHÔNG ném dù attempt lỗi', error?.message ?? '')
  check(data === 0, 'đếm 0 attempt chấm được', String(data))

  const s = await readAttemptScore(admin, a.attemptId)
  check(s?.status === 'in_progress', 'attempt ở lại in_progress để lượt sau thử lại', s?.status)
  await cleanupAttempt(admin, a)
} finally {
  await cleanupScoreConversion(admin, scoresBefore)
}

try {
  await seedScoreConversion(admin)

  // ── Quét đúng attempt quá hạn, KHÔNG cắt oan attempt còn giờ ──────────────
  console.log('\n══ quét đúng đối tượng ══')
  {
    const expired = await buildAttempt(admin, teacherId, exam.examId, EXPIRED_AGO)
    const inTime = await buildAttempt(admin, teacherId, exam.examId, IN_TIME_AGO)
    await putAnswerAt(admin, expired.attemptId, qid(101), exam.answerByNo.get(101)!, new Date())
    await putAnswerAt(admin, inTime.attemptId, qid(101), exam.answerByNo.get(101)!, new Date())

    const { data, error } = await sweep()
    check(error === null, 'sweep chạy không lỗi', error?.message ?? '')
    check(data === 1, 'chấm ĐÚNG 1 attempt (không phải cả hai)', String(data))

    const e = await readAttemptScore(admin, expired.attemptId)
    check(e?.status === 'submitted', 'attempt quá hạn → submitted', e?.status)
    check(e?.scaled_reading !== null, 'có điểm cho phần đã sync', String(e?.scaled_reading))

    // ĐỐI CHỨNG quan trọng nhất: cron KHÔNG được cắt ngang người đang làm bài.
    const t = await readAttemptScore(admin, inTime.attemptId)
    check(t?.status === 'in_progress', 'ĐỐI CHỨNG: attempt còn giờ KHÔNG bị chấm', t?.status)
    check(t?.scaled_reading === null, 'ĐỐI CHỨNG: chưa ghi điểm gì cho nó')

    await cleanupAttempt(admin, expired)
    await cleanupAttempt(admin, inTime)
  }

  // ── Biên: vừa quá deadline nhưng CHƯA quá biên 5 phút ─────────────────────
  console.log('\n══ biên 5 phút: không cắt ngang lúc đang nộp ══')
  {
    // Quá deadline Reading 60s — học sinh có thể đang bấm nộp ngay lúc này.
    const a = await buildAttempt(admin, teacherId, exam.examId, 4500 + 60)
    const { data } = await sweep()
    check(data === 0, 'quá hạn 60s → CHƯA quét (còn trong biên)', String(data))
    const s = await readAttemptScore(admin, a.attemptId)
    check(s?.status === 'in_progress', 'vẫn in_progress', s?.status)
    await cleanupAttempt(admin, a)
  }

  // ── Bỏ dở giữa Listening: không có nhánh này thì kẹt vĩnh viễn ────────────
  console.log('\n══ bỏ dở giữa Listening ══')
  {
    const full = await buildExam(admin, teacherId, '[CRON-TEST] Đề có audio', 3)
    await addAudioPart(admin, full.examId, 1)
    const a = await buildAttempt(admin, teacherId, full.examId, 60)
    // Bắt đầu Listening từ lâu, chưa bao giờ sang Reading.
    await setAttemptTiming(admin, a.attemptId, {
      listeningStartedAt: new Date(Date.now() - (2700 + 300 + 120) * 1000),
      readingStartedAt: null,
    })

    const { data } = await sweep()
    check(data === 1, 'quét được attempt kẹt ở Listening', String(data))
    const s = await readAttemptScore(admin, a.attemptId)
    check(s?.status === 'submitted', 'được chốt, không kẹt in_progress mãi', s?.status)
    check(s?.raw_reading === 0, 'raw_reading = 0 (chưa từng sang Reading)', String(s?.raw_reading))

    await cleanupAttempt(admin, a)
    await cleanupExam(admin, full.examId)
  }
} finally {
  await cleanupScoreConversion(admin, scoresBefore)
}

// ── Job đã đăng ký với pg_cron ──────────────────────────────────────────────
console.log('\n══ cron job ══')
{
  // `cron.job` không nằm trong schema được Data API expose → đọc qua RPC không
  // được. Dùng chính hàm sweep làm bằng chứng hàm tồn tại, và kiểm job bằng SQL
  // trong suite `test:schema` là việc khác. Ở đây chỉ cần: hàm gọi được.
  const { error } = await sweep()
  check(error === null, 'grade_expired_attempts gọi được bằng service_role', error?.message ?? '')
}

// ── Quyền EXECUTE ───────────────────────────────────────────────────────────
console.log('\n══ quyền EXECUTE ══')
{
  const anon = createClient(env.apiUrl, env.publishableKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const a = await buildAttempt(admin, teacherId, exam.examId, IN_TIME_AGO)

  const { error } = await anon.rpc('grade_attempt', { p_attempt_id: a.attemptId })
  check(error !== null, 'anon KHÔNG gọi được grade_attempt', error === null ? 'GỌI ĐƯỢC!' : '')
  check(error?.code === '42501', 'lỗi là insufficient_privilege', error?.code ?? '')

  const { error: sweepErr } = await anon.rpc('grade_expired_attempts')
  check(sweepErr?.code === '42501', 'anon KHÔNG gọi được grade_expired_attempts', sweepErr?.code ?? '')

  const { error: deadlineErr } = await anon.rpc('attempt_deadlines', { p_attempt_id: a.attemptId })
  check(deadlineErr?.code === '42501', 'anon KHÔNG gọi được attempt_deadlines', deadlineErr?.code ?? '')

  // ĐỐI CHỨNG: service_role qua được cổng quyền (lỗi nếu có thì phải KHÁC 42501).
  const { error: svcErr } = await admin.rpc('grade_attempt', { p_attempt_id: a.attemptId })
  check(svcErr?.code !== '42501', 'ĐỐI CHỨNG: service_role không bị chặn quyền', svcErr?.code ?? 'không lỗi')

  await cleanupAttempt(admin, a)
}

console.log('\n══ harness tự kiểm ══')
check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

await cleanupExam(admin, exam.examId)
process.exit(h.summary('grade_expired_attempts + quyền đúng'))
