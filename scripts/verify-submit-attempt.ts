/**
 * Test Edge Function `submit-attempt` trên đường dây thật.
 *
 * Bốn thứ file này bảo vệ:
 *   1. Nộp bài trả về ĐIỂM, và KHÔNG trả mảnh đề nào (NEVER #1)
 *   2. Nộp 2 lần → lần 2 không chấm lại, điểm không đổi
 *   3. Chưa nạp `score_conversion` → 503 có mã riêng, bài VẪN được lưu
 *   4. Nộp muộn vẫn nhận, phần quá deadline bị clamp (§7)
 *
 * Chạy: npm run verify:submit-attempt
 */
import { createClient } from '@supabase/supabase-js'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'
import {
  buildAttempt, buildExam, cleanupAttempt, cleanupExam, getTeacherId,
  postFunction, readAnswerRows,
} from './lib/exam-fixtures.ts'
import {
  cleanupScoreConversion,
  fakeScaled,
  readAttemptScore,
  seedScoreConversion,
  snapshotScoreConversion,
} from './lib/grading-fixtures.ts'

const env = readLocalSupabaseEnv()
const FN = `${env.apiUrl}/functions/v1/submit-attempt`
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const h = makeHarness()
const check = h.want
const submit = (body: unknown) => postFunction(FN, body)

const teacherId = await getTeacherId(admin)
const exam = await buildExam(admin, teacherId, '[SUBMIT-TEST] Đề nộp bài', 5)
const qid = (no: number) => exam.byNo.get(no)!
const right = (no: number) => exam.answerByNo.get(no)!

/** Map đáp án đúng cho `n` câu đầu. */
const correctFor = (n: number) =>
  Object.fromEntries(Array.from({ length: n }, (_, i) => [qid(101 + i), right(101 + i)]))

// ── token không dùng được ───────────────────────────────────────────────────
console.log('\n══ token không dùng được ══')
{
  const r = await submit({ token: crypto.randomUUID(), answers: {} })
  check(r.status === 403, 'token không tồn tại → 403', String(r.status))
}
{
  const r = await submit({ token: 'không-phải-uuid', answers: {} })
  check(r.status === 403, 'token không phải UUID → 403', String(r.status))
}
{
  // Chưa bấm bắt đầu (chưa có mốc nào) → không có gì để nộp.
  const a = await buildAttempt(admin, teacherId, exam.examId, 60)
  await admin.from('exam_attempts')
    .update({ status: 'pending', reading_started_at: null }).eq('id', a.attemptId)
  const r = await submit({ token: a.token, answers: {} })
  check(r.status === 403, 'chưa bắt đầu → 403', String(r.status))
  await cleanupAttempt(admin, a)
}

// Bảng quy đổi có thể đang mang SỐ THẬT (GV đã nạp) — chụp lại trước khi đụng vào,
// và trả lại nguyên trạng trong `finally`. Xoá trắng là làm mất bảng thật.
const scoresBefore = await snapshotScoreConversion(admin)

// ── chưa nạp bảng quy đổi: 503 riêng, bài VẪN được lưu ──────────────────────
//
// Khối này CỐ Ý làm rỗng bảng. Trước đây nó chỉ cần đứng trước `seedScoreConversion`
// là bảng tự rỗng — đúng vì bảng luôn rỗng. Từ khi có số thật, phải nói ra ý định,
// bằng không submit trả 200 và phép thử xanh giả.
console.log('\n══ chưa nạp score_conversion ══')
try {
  await admin.from('score_conversion').delete().gte('raw_correct', 0)

  const a = await buildAttempt(admin, teacherId, exam.examId, 60)
  const r = await submit({ token: a.token, answers: correctFor(3) })

  check(r.status === 503, '503 chứ không phải 500 chung chung', String(r.status))
  check(r.json?.error === 'score_table_missing', 'có mã riêng để UI nói đúng việc', String(r.json?.error))

  // ĐIỂM QUAN TRỌNG NHẤT của khối này: bài làm KHÔNG được mất.
  const rows = await readAnswerRows(admin, a.attemptId)
  check(rows.length === 3, 'đáp án ĐÃ lưu dù chấm thất bại', `${rows.length} dòng`)
  const s = await readAttemptScore(admin, a.attemptId)
  check(s?.status === 'in_progress', 'ở lại in_progress → cron chấm sau khi nạp CSV', s?.status)
  await cleanupAttempt(admin, a)
} finally {
  await cleanupScoreConversion(admin, scoresBefore)
}

try {
  await seedScoreConversion(admin)

  // ── Nộp bình thường ───────────────────────────────────────────────────────
  console.log('\n══ nộp bài ══')
  {
    const a = await buildAttempt(admin, teacherId, exam.examId, 60)
    const r = await submit({ token: a.token, answers: correctFor(4) })

    check(r.status === 200, 'HTTP 200', String(r.status))
    check(r.json?.ok === true, 'ok = true')
    const score = r.json?.score as Record<string, unknown> | undefined
    check(score?.rawReading === 4, 'trả rawReading = 4', String(score?.rawReading))
    check(score?.scaledReading === fakeScaled(4), `trả scaledReading = ${fakeScaled(4)}`, String(score?.scaledReading))
    // Đề Reading-only → không bịa tổng TOEIC.
    check(score?.total === null, 'total = null (đề Reading-only)', String(score?.total))

    const s = await readAttemptScore(admin, a.attemptId)
    check(s?.status === 'submitted', 'DB: status = submitted', s?.status)

    // NEVER #1: response chỉ có điểm, không có mảnh đề nào.
    for (const k of ['correct_answer', 'explanation', 'transcript', 'question_text', 'option_a']) {
      check(!r.text.includes(k), `KHÔNG có "${k}" trong response`)
    }
    check(r.text.includes('scaledReading'), 'ĐỐI CHỨNG: response không rỗng', r.text.slice(0, 80))
    await cleanupAttempt(admin, a)
  }

  // ── Nộp 2 lần ─────────────────────────────────────────────────────────────
  console.log('\n══ nộp 2 lần ══')
  {
    const a = await buildAttempt(admin, teacherId, exam.examId, 60)
    const first = await submit({ token: a.token, answers: correctFor(2) })
    const before = await readAttemptScore(admin, a.attemptId)

    // Lần 2 gửi THÊM đáp án đúng — không được làm điểm tăng.
    const second = await submit({ token: a.token, answers: correctFor(5) })
    check(second.status === 200, 'lần 2 vẫn 200 (với client là kết cục thành công)', String(second.status))
    check(second.json?.alreadySubmitted === true, 'báo alreadySubmitted', String(second.json?.alreadySubmitted))

    const after = await readAttemptScore(admin, a.attemptId)
    check(after?.raw_reading === before?.raw_reading, 'raw không đổi', `${before?.raw_reading} → ${after?.raw_reading}`)
    check(after?.submitted_at === before?.submitted_at, 'submitted_at KHÔNG bị dời')
    const firstScore = first.json?.score as Record<string, unknown> | undefined
    const secondScore = second.json?.score as Record<string, unknown> | undefined
    check(
      secondScore?.scaledReading === firstScore?.scaledReading,
      'lần 2 trả đúng điểm cũ',
      `${firstScore?.scaledReading} → ${secondScore?.scaledReading}`,
    )
    await cleanupAttempt(admin, a)
  }

  // ── Nộp MUỘN: vẫn nhận, phần quá deadline bị clamp ────────────────────────
  console.log('\n══ nộp muộn (clamp, không reject — §7) ══')
  {
    // Reading bắt đầu 5000s trước → đã quá deadline 4500s + 30s grace.
    const a = await buildAttempt(admin, teacherId, exam.examId, 5000)
    const r = await submit({ token: a.token, answers: correctFor(3) })

    check(r.status === 200, 'KHÔNG reject bài nộp muộn', String(r.status))
    const s = await readAttemptScore(admin, a.attemptId)
    check(s?.status === 'submitted', 'vẫn được chốt', s?.status)
    // Snapshot này tới server SAU deadline → không câu nào được tính.
    check(s?.raw_reading === 0, 'raw = 0 (mọi câu sync sau deadline bị clamp)', String(s?.raw_reading))
    check(s?.scaled_reading === fakeScaled(0), 'vẫn có điểm sàn, không phải NULL', String(s?.scaled_reading))

    const rows = await readAnswerRows(admin, a.attemptId)
    check(rows.length === 3, 'ĐỐI CHỨNG: đáp án vẫn được lưu để GV xem lại', `${rows.length} dòng`)
    check(
      rows.every((x) => x.is_correct === null),
      'is_correct NULL — bị loại lúc chấm, không phải không lưu',
    )
    await cleanupAttempt(admin, a)
  }

  // ── answers rỗng: đã sync hết ở nhịp trước ────────────────────────────────
  console.log('\n══ nộp với answers rỗng ══')
  {
    const a = await buildAttempt(admin, teacherId, exam.examId, 60)
    const r = await submit({ token: a.token })
    check(r.status === 200, 'thiếu field answers vẫn nộp được', String(r.status))
    const s = await readAttemptScore(admin, a.attemptId)
    check(s?.status === 'submitted', 'vẫn chốt bài', s?.status)
    await cleanupAttempt(admin, a)
  }
} finally {
  await cleanupScoreConversion(admin, scoresBefore)
}

console.log('\n══ harness tự kiểm ══')
check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

await cleanupExam(admin, exam.examId)
process.exit(h.summary('submit-attempt đúng'))
