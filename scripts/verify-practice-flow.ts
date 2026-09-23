/**
 * E2E chế độ luyện tập: nhập tên → làm bài → nộp → làm lại vô hạn. ĐƯỜNG NỐI,
 * không phải từng mảnh. Phase 06 · CLAUDE.md §8.
 *
 * ─── VÌ SAO CẦN, KHI ĐÃ CÓ `test:practice` + `verify:practice-fn` ──────────────
 *
 * `test:practice` test 5 RPC (SQL trực tiếp). `verify:practice-fn` test từng Edge
 * Function một cách rời rạc. KHÔNG suite nào chứng minh:
 *
 *   1. Token từ `practice-join` THẬT SỰ đi được trọn đường: hub → start → submit
 *      → có đáp án — qua đúng những HTTP call thật, không phải gọi RPC trực tiếp.
 *   2. `is_disabled` bật GIỮA LÚC học sinh đang làm dở vẫn nộp được (RPC chấm
 *      điểm cố ý không kiểm cờ này — chỉ RPC mở lượt mới kiểm).
 *
 * Chạy: npm run verify:practice-flow
 */
import { createClient } from '@supabase/supabase-js'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'
import { buildExam, cleanupExam, getTeacherId, postFunction } from './lib/exam-fixtures.ts'
import { buildFullExam } from './lib/full-exam-fixture.ts'
import {
  cleanupScoreConversion,
  fakeScaled,
  seedScoreConversion,
  snapshotScoreConversion,
} from './lib/grading-fixtures.ts'

const env = readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const h = makeHarness()
const check = h.want

const JOIN = `${env.apiUrl}/functions/v1/practice-join`
const HUB = `${env.apiUrl}/functions/v1/practice-hub`
const START = `${env.apiUrl}/functions/v1/practice-start`
const SUBMIT = `${env.apiUrl}/functions/v1/practice-submit`

/** Chỉ những field script này thật sự đọc — xem `verify-practice-functions.ts`. */
type JoinResponse = { identityToken?: string; studentName?: string; error?: string }
type HubResponse = { studentName?: string; exams?: { id: string }[] }
type StartResponse = { practiceAttemptId?: string; questions?: { id: string; part: number }[]; error?: string }
type SubmitScore = {
  rawCorrect: number | null
  rawTotal: number | null
  scaledListening: number | null
  scaledReading: number | null
  total: number | null
}
type SubmitResponse = {
  scope?: string
  parts?: number[] | null
  score?: SubmitScore
  submittedAt?: string | null
  questions?: { id: string; part: number; correct_answer?: string }[]
  error?: string
}
async function typedPost<T>(url: string, body: unknown) {
  const r = await postFunction(url, body)
  return { status: r.status, text: r.text, json: r.json as T | null }
}

const join = (body: unknown) => typedPost<JoinResponse>(JOIN, body)
const hub = (body: unknown) => typedPost<HubResponse>(HUB, body)
const start = (body: unknown) => typedPost<StartResponse>(START, body)
const submit = (body: unknown) => typedPost<SubmitResponse>(SUBMIT, body)

/** Không key nào của lối ra bí mật được lọt vào một response KHÔNG được phép có nó. */
function checkNoSecrets(text: string, label: string) {
  for (const key of ['correct_answer', 'explanation', 'transcript', 'answer_key']) {
    check(!new RegExp(`"${key}"`).test(text), `${label}: KHÔNG có khoá "${key}"`)
  }
}

async function countIdentityTokensFor(studentId: string): Promise<number> {
  const { count, error } = await admin
    .from('practice_identity_tokens')
    .select('*', { count: 'exact', head: true })
    .eq('student_id', studentId)
  if (error) throw new Error(`đếm practice_identity_tokens thất bại: ${error.message}`)
  return count ?? 0
}

const teacherId = await getTeacherId(admin)
const studentIds: string[] = []

async function mkStudent(fullName: string): Promise<string> {
  const { data, error } = await admin
    .from('students')
    .insert({ full_name: fullName, created_by: teacherId })
    .select('id')
    .single()
  if (error) throw new Error(`tạo học sinh thất bại: ${error.message}`)
  studentIds.push(data!.id)
  return data!.id as string
}

// Đề chính: ĐỦ 200 câu, 7 part, có audio Part 1-4 — `is_disabled` mặc định `false`
// (hiện ngay khi tạo, phase 01 Key Insight 3), không cần bật tay.
const exam = await buildFullExam(admin, teacherId, '[PRACTICE-FLOW] Đề đủ 200 câu')

// Đề đã ẩn — GV bật `is_disabled` tay, khác mặc định.
const closedExam = await buildExam(admin, teacherId, '[PRACTICE-FLOW] Đã ẩn', 2)
await admin.from('exams').update({ is_disabled: true }).eq('id', closedExam.examId)

const scoresBefore = await snapshotScoreConversion(admin)

try {
  await seedScoreConversion(admin)

  const studentAId = await mkStudent('Practice Flow A')
  await mkStudent('Practice Flow B')

  // ── 2. join lặp lại → CÙNG token, bảng vẫn 1 hàng ─────────────────────────
  console.log('\n══ 2) practice-join: gọi lại → CÙNG token ══')
  let tokenA = ''
  {
    const r1 = await join({ name: 'Practice Flow A' })
    check(r1.status === 200, 'join lần 1 → 200', String(r1.status))
    tokenA = String(r1.json?.identityToken ?? '')
    check(tokenA !== '', 'có identityToken')

    const r2 = await join({ name: '  practice   FLOW a  ' })
    check(r2.json?.identityToken === tokenA, 'chuẩn hoá tên → CÙNG token', String(r2.json?.identityToken))
    check((await countIdentityTokensFor(studentAId)) === 1, 'practice_identity_tokens vẫn 1 hàng cho A')
  }

  const joinB = await join({ name: 'Practice Flow B' })
  const tokenB = String(joinB.json?.identityToken ?? '')
  check(tokenB !== '' && tokenB !== tokenA, 'em B có token riêng, khác A')

  // ── 3. practice-hub → đề CÓ trong danh sách khi is_disabled = false ───────
  console.log('\n══ 3) practice-hub: đề đang hiện thì có, đề đã ẩn thì không ══')
  {
    const r = await hub({ identityToken: tokenA })
    check(r.status === 200, 'HTTP 200', String(r.status))
    const ids = (r.json?.exams ?? []).map((e) => e.id)
    check(ids.includes(exam.examId), 'đề is_disabled=false → CÓ trong hub')
    check(!ids.includes(closedExam.examId), 'đề is_disabled=true → KHÔNG có trong hub')
  }

  // ── 4-5. practice-start scope=part part=5 → ĐẾM đúng 30 câu, KHÔNG lộ đáp án ─
  console.log('\n══ 4-5) practice-start part=5: đúng 30 câu, không lộ đáp án ══')
  let attemptPart5 = ''
  {
    const r = await start({ identityToken: tokenA, examId: exam.examId, scope: 'part', parts: [5] })
    check(r.status === 200, 'HTTP 200', String(r.status))
    attemptPart5 = String(r.json?.practiceAttemptId ?? '')
    check(attemptPart5 !== '', 'có practiceAttemptId')

    const questions = r.json?.questions ?? []
    check(questions.length === 30, 'ĐẾM: đúng 30 câu (PART_SPEC[5].count)', String(questions.length))
    check(
      questions.length > 0 && questions.every((q) => q.part === 5),
      'mọi câu trả về đều thuộc part 5',
    )
    checkNoSecrets(r.text, 'practice-start part=5')
  }

  // ── 6. practice-submit kèm đáp án Part 6 cố tình ──────────────────────────
  console.log('\n══ 6) practice-submit part=5: lọc đúng phạm vi, Part 6 KHÔNG lọt ══')
  {
    const answers: Record<string, string> = {}
    // 20/30 câu Part 5 đúng.
    for (let i = 0; i < 20; i++) answers[exam.byNo.get(101 + i)!] = exam.answerByNo.get(101 + i)!
    // Câu Part 6 cố tình trộn vào — ngoài scope 'part'=5.
    const strayQuestionId = exam.byNo.get(131)!
    answers[strayQuestionId] = exam.answerByNo.get(131)!

    const r = await submit({ identityToken: tokenA, practiceAttemptId: attemptPart5, answers })
    check(r.status === 200, 'HTTP 200', String(r.status))
    check(r.json?.score?.rawTotal === 30, 'rawTotal = 30 (đúng phạm vi part 5)', String(r.json?.score?.rawTotal))
    check(r.json?.score?.rawCorrect === 20, 'rawCorrect = 20 (câu Part 6 KHÔNG được tính)', String(r.json?.score?.rawCorrect))

    const questions = r.json?.questions ?? []
    check(questions.length === 30, 'ĐẾM: response trả đúng 30 câu, không phải 200', String(questions.length))
    check(questions.every((q) => q.part === 5), 'KHÔNG có câu part khác trong response')
    check(!questions.some((q) => q.id === strayQuestionId), 'câu Part 6 KHÔNG lọt vào payload trả về')
    check(
      questions.some((q) => typeof q.correct_answer === 'string'),
      'CÓ correct_answer trong response (đúng thiết kế, sau khi đã nộp)',
    )

    const { data: strayRows } = await admin
      .from('practice_answers')
      .select('question_id')
      .eq('attempt_id', attemptPart5)
      .eq('question_id', strayQuestionId)
    check((strayRows ?? []).length === 0, 'câu Part 6 cố tình gửi KHÔNG lọt vào practice_answers')
  }

  // ── 7. Nộp lại → idempotent ────────────────────────────────────────────────
  console.log('\n══ 7) practice-submit lại lượt đó → idempotent ══')
  {
    const first = await submit({ identityToken: tokenA, practiceAttemptId: attemptPart5, answers: {} })
    const submittedAtFirst = first.json?.submittedAt
    const again = await submit({
      identityToken: tokenA,
      practiceAttemptId: attemptPart5,
      answers: { [exam.byNo.get(101)!]: 'Z' },
    })
    check(again.json?.score?.rawCorrect === 20, 'nộp lại → rawCorrect KHÔNG đổi', String(again.json?.score?.rawCorrect))
    check(again.json?.submittedAt === submittedAtFirst, 'submittedAt KHÔNG đổi')
  }

  // ── 8. start lại scope=part part=5 → attemptId KHÁC (làm lại vô hạn) ──────
  console.log('\n══ 8) practice-start part=5 lần nữa → attempt MỚI ══')
  {
    const r = await start({ identityToken: tokenA, examId: exam.examId, scope: 'part', parts: [5] })
    check(r.status === 200, 'HTTP 200', String(r.status))
    check(
      typeof r.json?.practiceAttemptId === 'string' && r.json?.practiceAttemptId !== attemptPart5,
      'practiceAttemptId KHÁC lượt đã nộp — làm lại vô hạn',
      String(r.json?.practiceAttemptId),
    )
  }

  // ── 9. scope=full → 200 câu; total tra bảng ───────────────────────────────
  console.log('\n══ 9) practice-start/submit scope=full: 200 câu, total tra bảng ══')
  {
    const r = await start({ identityToken: tokenA, examId: exam.examId, scope: 'full' })
    check(r.status === 200, 'HTTP 200', String(r.status))
    const attemptFull = String(r.json?.practiceAttemptId ?? '')
    const questions = r.json?.questions ?? []
    check(questions.length === 200, 'ĐẾM: scope=full trả đúng 200 câu', String(questions.length))

    // Trả lời ĐÚNG cả 200 câu — raw_l = raw_r = 100 (Part 1-4 = 100 câu, Part 5-7 = 100 câu).
    const answers: Record<string, string> = {}
    for (const [no, id] of exam.byNo) answers[id] = exam.answerByNo.get(no)!

    const sr = await submit({ identityToken: tokenA, practiceAttemptId: attemptFull, answers })
    check(sr.status === 200, 'HTTP 200', String(sr.status))
    check(sr.json?.score?.rawTotal === 200, 'rawTotal = 200', String(sr.json?.score?.rawTotal))
    check(sr.json?.score?.rawCorrect === 200, 'rawCorrect = 200 (trả lời đúng hết)', String(sr.json?.score?.rawCorrect))
    check(
      sr.json?.score?.scaledListening === fakeScaled(100),
      'scaledListening tra bảng (raw=100)',
      String(sr.json?.score?.scaledListening),
    )
    check(
      sr.json?.score?.scaledReading === fakeScaled(100),
      'scaledReading tra bảng (raw=100)',
      String(sr.json?.score?.scaledReading),
    )
    check(
      sr.json?.score?.total === fakeScaled(100) + fakeScaled(100),
      'total = listening + reading TRA BẢNG (NEVER #9, không phải raw×5)',
      String(sr.json?.score?.total),
    )
    check((sr.json?.questions ?? []).length === 200, 'ĐẾM: response cũng trả đúng 200 câu')
  }

  // ── 10. Nộp bằng token của HS khác → 403 ──────────────────────────────────
  console.log('\n══ 10) practice-submit bằng identityToken của em KHÁC → 403 ══')
  {
    const r = await submit({ identityToken: tokenB, practiceAttemptId: attemptPart5, answers: {} })
    check(r.status === 403, 'HTTP 403', String(r.status))
    check(r.json?.error === 'invalid_identity', 'invalid_identity', String(r.json?.error))
  }

  // ── 11. start trên đề is_disabled=true → practice_closed ──────────────────
  console.log('\n══ 11) practice-start trên đề ĐÃ ẨN → practice_closed ══')
  {
    const r = await start({ identityToken: tokenA, examId: closedExam.examId, scope: 'full' })
    check(r.status === 403, 'HTTP 403', String(r.status))
    check(r.json?.error === 'practice_closed', 'practice_closed', String(r.json?.error))
  }

  // ── 12. Bật is_disabled GIỮA LÚC đang làm dở → vẫn nộp được ───────────────
  console.log('\n══ 12) ẩn đề giữa lúc đang làm → vẫn nộp được ══')
  {
    const started = await start({ identityToken: tokenA, examId: exam.examId, scope: 'part', parts: [6] })
    check(started.status === 200, 'mở lượt part=6 lúc còn hiện → 200', String(started.status))
    const attemptPart6 = String(started.json?.practiceAttemptId ?? '')

    await admin.from('exams').update({ is_disabled: true }).eq('id', exam.examId)

    const answers: Record<string, string> = {}
    for (let i = 0; i < 16; i++) answers[exam.byNo.get(131 + i)!] = exam.answerByNo.get(131 + i)!
    const r = await submit({ identityToken: tokenA, practiceAttemptId: attemptPart6, answers })
    check(r.status === 200, 'is_disabled=true GIỮA lượt → nộp VẪN 200', String(r.status))
    check(r.json?.score?.rawTotal === 16, 'rawTotal = 16 (PART_SPEC[6].count)', String(r.json?.score?.rawTotal))
    check(r.json?.score?.rawCorrect === 16, 'rawCorrect = 16 (trả lời đúng hết)', String(r.json?.score?.rawCorrect))
  }

  // ── 13. join với tên không có trong roster ────────────────────────────────
  console.log('\n══ 13) practice-join tên lạ → name_not_in_roster ══')
  {
    const r = await join({ name: 'Practice Flow Khong Ton Tai' })
    check(r.status === 404, 'HTTP 404', String(r.status))
    check(r.json?.error === 'name_not_in_roster', 'name_not_in_roster', String(r.json?.error))
    check(!r.text.includes('Practice Flow A'), 'message KHÔNG liệt kê tên nào trong roster')
    check(!r.text.includes('Practice Flow B'), 'message KHÔNG gợi ý tên gần giống')
  }

  // ── 14. Đếm hàng practice_identity_tokens: KHÔNG phình theo số lần gọi ────
  console.log('\n══ 14) practice_identity_tokens KHÔNG phình theo số lần gọi ══')
  {
    await join({ name: 'Practice Flow A' })
    await join({ name: 'PRACTICE FLOW A' })
    check(
      (await countIdentityTokensFor(studentAId)) === 1,
      'sau nhiều lần gọi practice-join, A vẫn đúng 1 hàng',
    )
  }

  console.log('\n══ harness tự kiểm ══')
  check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
} finally {
  await cleanupScoreConversion(admin, scoresBefore)
  for (const id of studentIds) await admin.from('students').delete().eq('id', id)
  await cleanupExam(admin, exam.examId)
  await cleanupExam(admin, closedExam.examId)
}

process.exit(h.summary('luồng luyện tập đúng từ đầu tới cuối'))
