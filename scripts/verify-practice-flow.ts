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
 *   2. `practice_enabled` tắt GIỮA LÚC học sinh đang làm dở vẫn nộp được (RPC
 *      chấm điểm cố ý không kiểm cờ này — chỉ RPC mở lượt mới kiểm).
 *   3. Đường thi thật (5 Edge Function + 2 migration) hoàn toàn không bị đụng bởi
 *      việc thêm luyện tập — bằng cả `git diff` rỗng LẪN đếm hàng DB không phình.
 *
 * Chạy: npm run verify:practice-flow
 */
import { execFileSync } from 'node:child_process'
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
  type BuiltAttempt,
} from './lib/exam-fixtures.ts'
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
const START_ATTEMPT = `${env.apiUrl}/functions/v1/start-attempt`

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
type SessionResponse = { phase?: string; questions?: unknown[] }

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

async function countExamAttempts(): Promise<number> {
  const { count, error } = await admin.from('exam_attempts').select('*', { count: 'exact', head: true })
  if (error) throw new Error(`đếm exam_attempts thất bại: ${error.message}`)
  return count ?? 0
}
async function countAttemptAnswers(): Promise<number> {
  const { count, error } = await admin.from('attempt_answers').select('*', { count: 'exact', head: true })
  if (error) throw new Error(`đếm attempt_answers thất bại: ${error.message}`)
  return count ?? 0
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
let realAttempt: BuiltAttempt | null = null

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

// Đề chính: ĐỦ 200 câu, 7 part, có audio Part 1-4 — is_published=false + practice_enabled=true,
// đúng tổ hợp "đề cũ đã đóng thi thật, còn mở luyện tập" (phase 01, Key Insights).
const exam = await buildFullExam(admin, teacherId, '[PRACTICE-FLOW] Đề đủ 200 câu')
await admin.from('exams').update({ is_published: false, practice_enabled: true }).eq('id', exam.examId)

// Đề chưa bật luyện tập (mặc định practice_enabled=false).
const closedExam = await buildExam(admin, teacherId, '[PRACTICE-FLOW] Chưa bật luyện tập', 2)

// Đề THI THẬT riêng — Reading-only 3 câu, is_published=true (mặc định của buildExam) —
// dùng để chứng minh đường thi thật không bị đụng (bước 15).
const realExam = await buildExam(admin, teacherId, '[PRACTICE-FLOW] Đề thi thật', 3)

const scoresBefore = await snapshotScoreConversion(admin)

try {
  await seedScoreConversion(admin)

  const studentAId = await mkStudent('Practice Flow A')
  await mkStudent('Practice Flow B')

  // Mốc trước khi chạm bất kỳ endpoint luyện tập nào — để bước 15 so sánh.
  const attemptsBefore = await countExamAttempts()
  const answersBefore = await countAttemptAnswers()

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

  // ── 3. practice-hub → đề CÓ trong danh sách dù is_published = false ───────
  console.log('\n══ 3) practice-hub: đề chưa publish vẫn hiện ══')
  {
    const r = await hub({ identityToken: tokenA })
    check(r.status === 200, 'HTTP 200', String(r.status))
    const ids = (r.json?.exams ?? []).map((e) => e.id)
    check(ids.includes(exam.examId), 'đề is_published=false + practice_enabled=true → CÓ trong hub')
    check(!ids.includes(closedExam.examId), 'đề practice_enabled=false → KHÔNG có trong hub')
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

  // ── 11. start trên đề practice_enabled=false → practice_closed ────────────
  console.log('\n══ 11) practice-start trên đề CHƯA bật luyện tập → practice_closed ══')
  {
    const r = await start({ identityToken: tokenA, examId: closedExam.examId, scope: 'full' })
    check(r.status === 403, 'HTTP 403', String(r.status))
    check(r.json?.error === 'practice_closed', 'practice_closed', String(r.json?.error))
  }

  // ── 12. Tắt practice_enabled GIỮA LÚC đang làm dở → vẫn nộp được ──────────
  console.log('\n══ 12) tắt practice_enabled giữa lúc đang làm → vẫn nộp được ══')
  {
    const started = await start({ identityToken: tokenA, examId: exam.examId, scope: 'part', parts: [6] })
    check(started.status === 200, 'mở lượt part=6 lúc còn bật → 200', String(started.status))
    const attemptPart6 = String(started.json?.practiceAttemptId ?? '')

    await admin.from('exams').update({ practice_enabled: false }).eq('id', exam.examId)

    const answers: Record<string, string> = {}
    for (let i = 0; i < 16; i++) answers[exam.byNo.get(131 + i)!] = exam.answerByNo.get(131 + i)!
    const r = await submit({ identityToken: tokenA, practiceAttemptId: attemptPart6, answers })
    check(r.status === 200, 'practice_enabled=false GIỮA lượt → nộp VẪN 200', String(r.status))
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

  // ── 15. Đường thi thật KHÔNG bị đụng ───────────────────────────────────────
  console.log('\n══ 15) đường thi thật KHÔNG bị đụng ══')
  {
    // 15a. Toàn bộ luồng luyện tập ở trên KHÔNG thêm hàng nào vào exam_attempts /
    // attempt_answers — hai bảng của đường thi thật.
    const attemptsAfterPractice = await countExamAttempts()
    const answersAfterPractice = await countAttemptAnswers()
    check(
      attemptsAfterPractice === attemptsBefore,
      'luyện tập KHÔNG thêm hàng nào vào exam_attempts',
      `${attemptsBefore} → ${attemptsAfterPractice}`,
    )
    check(
      answersAfterPractice === answersBefore,
      'luyện tập KHÔNG thêm hàng nào vào attempt_answers',
      `${answersBefore} → ${answersAfterPractice}`,
    )

    // 15b. `start-attempt` (đường thi thật) vẫn chạy bình thường.
    realAttempt = await buildAttempt(admin, teacherId, realExam.examId)
    const rs = await typedPost<SessionResponse>(START_ATTEMPT, { token: realAttempt.token })
    check(rs.status === 200, 'start-attempt (thi thật) vẫn 200', String(rs.status))
    check(rs.json?.phase === 'reading', 'attempt thi thật vào đúng phase', String(rs.json?.phase))
    check(
      (rs.json?.questions ?? []).length === 3,
      'attempt thi thật trả đúng 3 câu Part 5 của chính nó',
      String((rs.json?.questions ?? []).length),
    )
    check(
      (await countExamAttempts()) === attemptsAfterPractice + 1,
      'đúng MỘT attempt mới sinh ra — của chính bước kiểm này, không phải rò rỉ từ luyện tập',
    )

    // 15c. `git diff` rỗng trên 5 Edge Function + 2 migration của đường thi thật.
    const REAL_EXAM_PATHS = [
      'supabase/functions/start-attempt',
      'supabase/functions/sync-answers',
      'supabase/functions/submit-attempt',
      'supabase/functions/start-listening',
      'supabase/functions/report-stall',
      'supabase/migrations/20260731100000_grade_attempt_function.sql',
      'supabase/migrations/20260731160000_audio_per_group.sql',
    ]
    const diff = execFileSync('git', ['diff', '--name-only', 'HEAD', '--', ...REAL_EXAM_PATHS], {
      encoding: 'utf8',
    }).trim()
    check(diff === '', 'git diff RỖNG trên 5 Edge Function + 2 migration thi thật', diff || '(rỗng)')

    // 15d. Luyện tập không mượn gate `review_unlocked_at` của §8.
    const grepOut = execFileSync(
      'bash',
      ['-c', 'grep -rn "review_unlocked_at" supabase/functions/practice-*/ || true'],
      { encoding: 'utf8' },
    ).trim()
    check(grepOut === '', 'luyện tập KHÔNG mượn gate review_unlocked_at', grepOut || '(rỗng)')
  }

  console.log('\n══ harness tự kiểm ══')
  check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
} finally {
  await cleanupScoreConversion(admin, scoresBefore)
  if (realAttempt) await cleanupAttempt(admin, realAttempt)
  for (const id of studentIds) await admin.from('students').delete().eq('id', id)
  await cleanupExam(admin, exam.examId)
  await cleanupExam(admin, closedExam.examId)
  await cleanupExam(admin, realExam.examId)
}

process.exit(h.summary('luồng luyện tập đúng từ đầu tới cuối, đường thi thật không bị đụng'))
