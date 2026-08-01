/**
 * Test `get-result` — LỐI RA DUY NHẤT của `correct_answer` trong cả dự án.
 *
 * Ba điều kiện, thiếu một là vi phạm NEVER #1 hoặc §8:
 *   1. token hợp lệ
 *   2. đã nộp bài — chưa nộp thì KHÔNG lộ điểm
 *   3. `review_unlocked_at` KHÁC NULL mới có đáp án
 *
 * Điều kiện 3 KHÔNG suy ra được từ 2. `status = 'submitted'` một mình nghĩa là em
 * nộp sớm có đáp án đầy đủ trong tay khi lớp còn đang thi.
 *
 * Cách kiểm: grep TEXT THÔ của response, không parse JSON rồi đọc field. Một cột bí
 * mật lọt vào qua đường không ai ngờ (tên khác, lồng sâu hơn) vẫn hiện trong text.
 *
 * Chạy: npm run verify:get-result
 */
import { createClient } from '@supabase/supabase-js'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'
import {
  buildAttempt,
  buildExam,
  cleanupAttempt,
  cleanupExam,
  getTeacherId,
  postFunction,
} from './lib/exam-fixtures.ts'
import {
  cleanupScoreConversion,
  fakeScaled,
  seedScoreConversion,
  snapshotScoreConversion,
} from './lib/grading-fixtures.ts'

const env = readLocalSupabaseEnv()
const FN = `${env.apiUrl}/functions/v1/get-result`
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const h = makeHarness()
const check = h.want
type ScoreShape = {
  rawListening: number | null
  rawReading: number | null
  scaledListening: number | null
  scaledReading: number | null
  total: number | null
}

const getResult = async (token: string) => {
  const r = await postFunction(FN, { token })
  // `postFunction` trả `json` không kiểu — khai tại đây thay vì rải `as` khắp file.
  return r as typeof r & { json?: { score?: ScoreShape; [k: string]: unknown } }
}

/** Nội dung BÍ MẬT thật trong fixture — grep theo GIÁ TRỊ, không chỉ theo khoá. */
const SECRET_EXPLANATION = 'GIAI THICH BI MAT khong duoc lo'
const SECRET_TRANSCRIPT = 'TRANSCRIPT BI MAT khong duoc lo'

const teacherId = await getTeacherId(admin)
const exam = await buildExam(admin, teacherId, '[RESULT-TEST] De xem lai', 5)
const qid = (no: number) => exam.byNo.get(no)!
const right = (no: number) => exam.answerByNo.get(no)!

// Bảng quy đổi có thể đang mang SỐ THẬT (GV đã nạp) — chụp lại trước khi đè bảng giả,
// và trả lại nguyên trạng trong `finally`. Xoá trắng là làm mất bảng thật.
const scoresBefore = await snapshotScoreConversion(admin)

try {
  await seedScoreConversion(admin)

  // Nhồi giải thích + transcript thật vào đề: không có nội dung bí mật thì phép thử
  // "không lộ" đúng vì bảng rỗng, không vì code chặn.
  await admin.from('questions').update({ explanation: SECRET_EXPLANATION }).eq('exam_id', exam.examId)
  await admin
    .from('question_groups')
    .update({ transcript: SECRET_TRANSCRIPT })
    .eq('exam_id', exam.examId)

  // ── token không dùng được ─────────────────────────────────────────────────
  console.log('\n══ token không dùng được ══')
  {
    const r = await getResult(crypto.randomUUID())
    check(r.status === 403, 'token lạ → 403', String(r.status))
    check(!/correct_answer/.test(r.text), 'không lộ gì trong response lỗi')

    const bad = await postFunction(FN, { token: 'khong-phai-uuid' })
    check(bad.status === 403, 'chuỗi rác → 403', String(bad.status))
  }

  // ── CHƯA nộp: không được lộ điểm ──────────────────────────────────────────
  console.log('\n══ chưa nộp bài ══')
  {
    const live = await buildAttempt(admin, teacherId, exam.examId)
    const r = await getResult(live.token)
    check(r.status === 403, 'attempt in_progress → 403', String(r.status))
    check(!/scaled|total_score|"score"/.test(r.text), 'KHÔNG lộ điểm giữa giờ thi', r.text.slice(0, 90))
    // Cùng thông điệp với token sai — không thành oracle nói token nào đang thi dở.
    check(/invalid_token/.test(r.text), 'dùng chung thông điệp với token sai')
    await cleanupAttempt(admin, live)
  }

  // ── Đã nộp, review CHƯA mở ────────────────────────────────────────────────
  console.log('\n══ đã nộp, review CHƯA mở ══')
  const done = await buildAttempt(admin, teacherId, exam.examId)
  {
    // Trả đúng 3/5 câu rồi nộp qua đúng đường thật.
    const answers = Object.fromEntries(
      [101, 102, 103].map((no) => [qid(no), right(no)]),
    )
    const submitted = await postFunction(`${env.apiUrl}/functions/v1/submit-attempt`, {
      token: done.token,
      answers,
    })
    check(submitted.status === 200, 'nộp bài được', String(submitted.status))

    const r = await getResult(done.token)
    check(r.status === 200, 'get-result trả 200', String(r.status))
    check(r.json?.reviewUnlocked === false, 'reviewUnlocked = false', String(r.json?.reviewUnlocked))

    // ĐIỂM: phải có.
    check(r.json?.score?.scaledReading === fakeScaled(3), 'có điểm Reading đúng',
      String(r.json?.score?.scaledReading))
    check(r.json?.score?.rawReading === 3, 'raw = 3 câu đúng', String(r.json?.score?.rawReading))

    // BREAKDOWN: phải có, và phải đúng.
    const byPart = new Map(
      ((r.json?.breakdown ?? []) as { part: number; total: number; correct: number }[]).map((b) => [
        b.part,
        b,
      ]),
    )
    check(byPart.size === 2, 'breakdown có 2 part (fixture: Part 2 + Part 5)', String(byPart.size))
    check(byPart.get(5)?.total === 5, 'Part 5 tổng 5 câu', String(byPart.get(5)?.total))
    check(byPart.get(5)?.correct === 3, 'Part 5 đúng 3 câu', String(byPart.get(5)?.correct))
    check(byPart.get(2)?.total === 1 && byPart.get(2)?.correct === 0,
      'Part 2 không trả lời → 0/1', JSON.stringify(byPart.get(2)))

    // BÍ MẬT: không được có, kiểm cả KHOÁ và GIÁ TRỊ.
    for (const key of ['correct_answer', 'explanation', 'transcript', 'answer_key']) {
      check(!r.text.includes(key), `payload KHÔNG chứa khoá "${key}"`)
    }
    check(!r.text.includes(SECRET_EXPLANATION), 'payload KHÔNG chứa nội dung giải thích')
    check(!r.text.includes(SECRET_TRANSCRIPT), 'payload KHÔNG chứa nội dung transcript')
    check(r.json?.questions === undefined, 'không có mảng questions')
    check(r.json?.groups === undefined, 'không có mảng groups')

    // ĐỐI CHỨNG: nội dung bí mật THẬT SỰ nằm trong DB. Không có câu này thì mọi
    // phép thử trên PASS vì đề rỗng, không vì code chặn.
    const { data: probe } = await admin
      .from('questions')
      .select('correct_answer, explanation')
      .eq('exam_id', exam.examId)
      .limit(1)
      .single()
    check(probe?.explanation === SECRET_EXPLANATION,
      'ĐỐI CHỨNG: giải thích bí mật có thật trong DB', String(probe?.explanation).slice(0, 30))
    check(typeof probe?.correct_answer === 'string' && probe.correct_answer.length === 1,
      'ĐỐI CHỨNG: correct_answer có thật trong DB', String(probe?.correct_answer))
  }

  // ── GV mở review ──────────────────────────────────────────────────────────
  console.log('\n══ GV mở review ══')
  {
    await admin
      .from('exam_attempts')
      .update({ review_unlocked_at: new Date().toISOString() })
      .eq('id', done.attemptId)

    const r = await getResult(done.token)
    check(r.status === 200, 'vẫn 200', String(r.status))
    check(r.json?.reviewUnlocked === true, 'reviewUnlocked = true')

    check(r.text.includes('correct_answer'), 'GIỜ MỚI có correct_answer')
    check(r.text.includes(SECRET_EXPLANATION), 'có nội dung giải thích')
    check(r.text.includes(SECRET_TRANSCRIPT), 'có transcript')

    const qs = (r.json?.questions ?? []) as {
      question_no: number
      correct_answer: string
      selected: string | null
      isCorrect: boolean | null
    }[]
    check(qs.length === 6, 'đủ 6 câu (5 Part 5 + 1 Part 2)', String(qs.length))

    const q101 = qs.find((q) => q.question_no === 101)
    check(q101?.selected === right(101), 'câu 101 mang đáp án HS đã chọn', String(q101?.selected))
    check(q101?.isCorrect === true, 'câu 101 đúng')
    check(q101?.correct_answer === right(101), 'câu 101 mang đáp án đúng', String(q101?.correct_answer))

    const q105 = qs.find((q) => q.question_no === 105)
    check(q105?.selected === null, 'câu không trả lời → selected = null', String(q105?.selected))
    // NULL chứ không phải false: "không trả lời" khác "trả lời sai".
    check(q105?.isCorrect === null, 'câu không trả lời → isCorrect = null', String(q105?.isCorrect))

    // Điểm và breakdown KHÔNG đổi khi mở review — mở review không phải chấm lại.
    check(r.json?.score?.rawReading === 3, 'điểm không đổi sau khi mở review',
      String(r.json?.score?.rawReading))
  }

  // ── Mở review cho attempt này KHÔNG ảnh hưởng attempt khác ────────────────
  console.log('\n══ cách ly giữa các attempt ══')
  {
    const other = await buildAttempt(admin, teacherId, exam.examId)
    await postFunction(`${env.apiUrl}/functions/v1/submit-attempt`, {
      token: other.token,
      answers: { [qid(101)]: right(101) },
    })

    const r = await getResult(other.token)
    check(r.json?.reviewUnlocked === false,
      'attempt KHÁC trên CÙNG đề vẫn khoá (cờ ở attempt, không ở exams)',
      String(r.json?.reviewUnlocked))
    check(!r.text.includes('correct_answer'), 'và không lộ đáp án')
    await cleanupAttempt(admin, other)
  }

  await cleanupAttempt(admin, done)

  console.log('\n══ harness tự kiểm ══')
  check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
} finally {
  await cleanupScoreConversion(admin, scoresBefore)
  await cleanupExam(admin, exam.examId)
}

process.exit(h.summary('get-result: hai mức hiển thị đúng'))
