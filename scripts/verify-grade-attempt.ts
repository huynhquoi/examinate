/**
 * Test `grade_attempt` — chấm điểm, clamp, idempotent. CLAUDE.md §7 · NEVER #9.
 *
 * Đây là phase dễ SAI MÀ IM LẶNG nhất của dự án: một bảng quy đổi lệch hay một
 * clamp sai cho ra điểm trông hợp lý cho cả lớp, và không có gì để đối chiếu.
 *
 * Chạy: npm run verify:grade-attempt
 */
import { createClient } from '@supabase/supabase-js'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'
import {
  buildAttempt, buildExam, cleanupAttempt, cleanupExam, getTeacherId, readAnswerRows,
} from './lib/exam-fixtures.ts'
import {
  addAudioPart,
  callGradeAttempt,
  cleanupScoreConversion,
  fakeScaled,
  putAnswerAt,
  readAttemptScore,
  seedScoreConversion,
  snapshotScoreConversion,
} from './lib/grading-fixtures.ts'

const env = readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const h = makeHarness()
const check = h.want

const READING_COUNT = 10
const READING_SECONDS = 4500
const teacherId = await getTeacherId(admin)
const exam = await buildExam(admin, teacherId, '[GRADE-TEST] Đề chấm điểm', READING_COUNT)
const qid = (no: number) => exam.byNo.get(no)!
const rightAnswer = (no: number) => exam.answerByNo.get(no)!
const wrongAnswer = (no: number) => (rightAnswer(no) === 'A' ? 'B' : 'A')

/** Mốc bắt đầu Reading của một attempt tạo bằng `buildAttempt(…, agoSeconds)`. */
const readingStart = (agoSeconds: number) => new Date(Date.now() - agoSeconds * 1000)
/** Deadline chấm = start + duration + 30s grace. */
const gradingDeadline = (agoSeconds: number) =>
  new Date(readingStart(agoSeconds).getTime() + (READING_SECONDS + 30) * 1000)

// Bảng quy đổi có thể đang mang SỐ THẬT (GV đã nạp) — chụp lại trước khi đè bảng giả,
// và trả lại nguyên trạng trong `finally`. Xoá trắng là làm mất bảng thật.
const scoresBefore = await snapshotScoreConversion(admin)

try {
  await seedScoreConversion(admin)

  // ── Chấm cơ bản ───────────────────────────────────────────────────────────
  console.log('\n══ chấm cơ bản ══')
  {
    const a = await buildAttempt(admin, teacherId, exam.examId, 60)
    // 7 đúng, 3 sai.
    for (let i = 0; i < READING_COUNT; i++) {
      const no = 101 + i
      await putAnswerAt(admin, a.attemptId, qid(no),
        i < 7 ? rightAnswer(no) : wrongAnswer(no), new Date())
    }

    const { error } = await callGradeAttempt(admin, a.attemptId)
    check(error === null, 'grade_attempt chạy không lỗi', error?.message ?? '')

    const s = await readAttemptScore(admin, a.attemptId)
    check(s?.status === 'submitted', 'status → submitted', s?.status)
    check(s?.submitted_at !== null, 'có submitted_at')
    check(s?.raw_reading === 7, 'raw_reading = 7', String(s?.raw_reading))
    check(s?.scaled_reading === fakeScaled(7), `scaled_reading = ${fakeScaled(7)}`, String(s?.scaled_reading))

    // ĐỐI CHỨNG NEVER #9: tra bảng, KHÔNG nhân 5.
    check(
      s?.scaled_reading !== 7 * 5,
      'NEVER #9: scaled KHÔNG bằng raw×5 (bảng phi tuyến)',
      `bảng=${s?.scaled_reading} · raw×5=${35}`,
    )

    // is_correct được ghi cho từng câu (trang xem lại phase 09 cần).
    const rows = await readAnswerRows(admin, a.attemptId)
    check(rows.filter((r) => r.is_correct === true).length === 7, 'ghi is_correct=true cho 7 câu')
    check(rows.filter((r) => r.is_correct === false).length === 3, 'ghi is_correct=false cho 3 câu')

    await cleanupAttempt(admin, a)
  }

  // ── Đề Reading-only: KHÔNG bịa điểm Listening ─────────────────────────────
  console.log('\n══ đề Reading-only ══')
  {
    const a = await buildAttempt(admin, teacherId, exam.examId, 60)
    await putAnswerAt(admin, a.attemptId, qid(101), rightAnswer(101), new Date())
    await callGradeAttempt(admin, a.attemptId)

    const s = await readAttemptScore(admin, a.attemptId)
    check(s?.raw_listening === null, 'raw_listening = NULL', String(s?.raw_listening))
    check(s?.scaled_listening === null, 'scaled_listening = NULL', String(s?.scaled_listening))
    // Cộng điểm sàn Listening vào là nói dối: ngụ ý học sinh ĐÃ thi phần nghe.
    check(s?.total_score === null, 'total_score = NULL (không phải tổng TOEIC)', String(s?.total_score))
    check(s?.scaled_reading !== null, 'ĐỐI CHỨNG: vẫn có điểm Reading', String(s?.scaled_reading))
    await cleanupAttempt(admin, a)
  }

  // ── CLAMP ở đúng biên ─────────────────────────────────────────────────────
  console.log('\n══ clamp theo server_synced_at (deadline + 30s grace) ══')
  {
    const AGO = 5000 // đã quá deadline 4500s
    const a = await buildAttempt(admin, teacherId, exam.examId, AGO)
    const deadline = gradingDeadline(AGO)
    const at = (offsetSec: number) => new Date(deadline.getTime() + offsetSec * 1000)

    // 3 câu đúng, sync ở 3 mốc khác nhau quanh biên.
    await putAnswerAt(admin, a.attemptId, qid(101), rightAnswer(101), at(-1))
    await putAnswerAt(admin, a.attemptId, qid(102), rightAnswer(102), at(-29))
    await putAnswerAt(admin, a.attemptId, qid(103), rightAnswer(103), at(+1))

    await callGradeAttempt(admin, a.attemptId)
    const rows = await readAnswerRows(admin, a.attemptId)
    const byId = new Map(rows.map((r) => [r.question_id, r.is_correct]))

    check(byId.get(qid(101)) === true, 'trước deadline 1s → TÍNH', String(byId.get(qid(101))))
    check(byId.get(qid(102)) === true, 'trong grace (deadline−29s) → TÍNH', String(byId.get(qid(102))))
    check(byId.get(qid(103)) === null, 'sau deadline 1s → is_correct NULL, KHÔNG tính', String(byId.get(qid(103))))

    const s = await readAttemptScore(admin, a.attemptId)
    check(s?.raw_reading === 2, 'raw_reading = 2 (câu muộn bị loại)', String(s?.raw_reading))
    // Không reject: bài vẫn được chốt và vẫn có điểm phần hợp lệ.
    check(s?.status === 'submitted', 'vẫn chốt bài, KHÔNG reject (§7)', s?.status)
    await cleanupAttempt(admin, a)
  }

  // ── Idempotent ────────────────────────────────────────────────────────────
  console.log('\n══ idempotent: chấm 2 lần ══')
  {
    const a = await buildAttempt(admin, teacherId, exam.examId, 60)
    await putAnswerAt(admin, a.attemptId, qid(101), rightAnswer(101), new Date())
    await callGradeAttempt(admin, a.attemptId)
    const first = await readAttemptScore(admin, a.attemptId)

    // Học sinh (hoặc tab cũ) đổi đáp án sau khi đã chốt, rồi chấm lại.
    await putAnswerAt(admin, a.attemptId, qid(102), rightAnswer(102), new Date())
    const { error } = await callGradeAttempt(admin, a.attemptId)
    check(error === null, 'lần 2 không lỗi', error?.message ?? '')

    const second = await readAttemptScore(admin, a.attemptId)
    check(second?.raw_reading === first?.raw_reading, 'raw không đổi', `${first?.raw_reading} → ${second?.raw_reading}`)
    check(second?.scaled_reading === first?.scaled_reading, 'scaled không đổi')
    check(second?.submitted_at === first?.submitted_at, 'submitted_at KHÔNG bị dời', `${first?.submitted_at}`)
    await cleanupAttempt(admin, a)
  }

  // ── Có Listening → tính đủ 2 section + total ──────────────────────────────
  console.log('\n══ đề có Listening ══')
  {
    const full = await buildExam(admin, teacherId, '[GRADE-TEST] Đề có audio', 5)
    await addAudioPart(admin, full.examId, 1)
    const a = await buildAttempt(admin, teacherId, full.examId, 60)
    await putAnswerAt(admin, a.attemptId, full.byNo.get(101)!, full.answerByNo.get(101)!, new Date())

    await callGradeAttempt(admin, a.attemptId)
    const s = await readAttemptScore(admin, a.attemptId)
    check(s?.raw_listening === 0, 'raw_listening = 0 (không làm câu nghe nào)', String(s?.raw_listening))
    check(s?.scaled_listening === fakeScaled(0), `scaled_listening = ${fakeScaled(0)}`, String(s?.scaled_listening))
    check(s?.raw_reading === 1, 'raw_reading = 1', String(s?.raw_reading))
    check(
      s?.total_score === fakeScaled(0) + fakeScaled(1),
      'total = listening + reading',
      `${s?.total_score}`,
    )
    await cleanupAttempt(admin, a)
    await cleanupExam(admin, full.examId)
  }
} finally {
  await cleanupScoreConversion(admin, scoresBefore)
}

// ── score_conversion RỖNG: raise, KHÔNG im lặng trả NULL ────────────────────
//
// Khối này CỐ Ý làm rỗng bảng rồi khôi phục. Trước đây nó dựa vào việc `finally` ở
// trên "dọn = xoá sạch", nên chỉ cần đứng sau là bảng tự rỗng. Từ khi dọn nghĩa là
// TRẢ LẠI NGUYÊN TRẠNG, sự trùng hợp đó mất — và nếu bảng đang mang số thật thì
// grade_attempt chấm được, phép thử này xanh giả.
console.log('\n══ chưa nạp bảng quy đổi ══')
try {
  await admin.from('score_conversion').delete().gte('raw_correct', 0)

  const a = await buildAttempt(admin, teacherId, exam.examId, 60)
  await putAnswerAt(admin, a.attemptId, qid(101), rightAnswer(101), new Date())

  const { error } = await callGradeAttempt(admin, a.attemptId)
  check(error !== null, 'RAISE chứ không chấm bừa', error === null ? 'KHÔNG lỗi!' : error.code ?? '')
  check(error?.code === 'P0002', 'errcode P0002 để client nhận diện được', error?.code ?? '')

  const s = await readAttemptScore(admin, a.attemptId)
  // Ở lại in_progress → cron tự chấm sau khi GV nạp CSV, không cần thao tác tay.
  check(s?.status === 'in_progress', 'attempt ở lại in_progress', s?.status)
  check(s?.scaled_reading === null, 'không ghi điểm nửa vời', String(s?.scaled_reading))
  await cleanupAttempt(admin, a)
} finally {
  await cleanupScoreConversion(admin, scoresBefore)
}

// Quyền EXECUTE trên grade_attempt / grade_expired_attempts / attempt_deadlines:
// xem `verify:grade-cron` — cùng chỗ với test đường cron, vì cùng là "vỏ" quanh hàm chấm.

console.log('\n══ harness tự kiểm ══')
check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

await cleanupExam(admin, exam.examId)
process.exit(h.summary('grade_attempt đúng'))
