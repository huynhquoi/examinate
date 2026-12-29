import { createClient } from '@supabase/supabase-js'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { makeStudentAccounts } from './lib/account-fixtures.ts'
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

const HUB = `${env.apiUrl}/functions/v1/practice-hub`
const START = `${env.apiUrl}/functions/v1/practice-start`
const SUBMIT = `${env.apiUrl}/functions/v1/practice-submit`

type HubResponse = {
  studentName?: string
  exams?: { id: string }[]
  tags?: { id: string; name: string; examCount?: number }[]
}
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
async function typedPost<T>(url: string, body: unknown, token?: string) {
  const r = await postFunction(url, body, token)
  return { status: r.status, text: r.text, json: r.json as T | null }
}

const hub = (body: unknown, token?: string) => typedPost<HubResponse>(HUB, body, token)
const start = (body: unknown, token?: string) => typedPost<StartResponse>(START, body, token)
const submit = (body: unknown, token?: string) => typedPost<SubmitResponse>(SUBMIT, body, token)

function checkNoSecrets(text: string, label: string) {
  for (const key of ['correct_answer', 'explanation', 'transcript', 'answer_key']) {
    check(!new RegExp(`"${key}"`).test(text), `${label}: KHÔNG có khoá "${key}"`)
  }
}

const teacherId = await getTeacherId(admin)

const accounts = makeStudentAccounts(admin, env, teacherId)

const exam = await buildFullExam(admin, teacherId, '[PRACTICE-FLOW] Đề đủ 200 câu')

const closedExam = await buildExam(admin, teacherId, '[PRACTICE-FLOW] Đã ẩn', 2)
await admin.from('exams').update({ is_disabled: true }).eq('id', closedExam.examId)

const scoresBefore = await snapshotScoreConversion(admin)

try {
  await seedScoreConversion(admin)

  const { token: tokenA } = await accounts.mk('Practice Flow A')
  const { token: tokenB } = await accounts.mk('Practice Flow B')

  console.log('\n══ 3) practice-hub: đề đang hiện thì có, đề đã ẩn thì không ══')
  {
    const r = await hub({}, tokenA)
    check(r.status === 200, 'HTTP 200', String(r.status))
    const ids = (r.json?.exams ?? []).map((e) => e.id)
    check(ids.includes(exam.examId), 'đề is_disabled=false → CÓ trong hub')
    check(!ids.includes(closedExam.examId), 'đề is_disabled=true → KHÔNG có trong hub')

    const tags = r.json?.tags ?? []
    check(
      tags.length > 0 && tags.every((t) => typeof t.examCount === 'number' && t.examCount >= 0),
      'mọi tag có examCount là số ≥ 0',
    )
    const visibleCount = (await hub({ tagId: tags[0]?.id }, tokenA)).json?.exams?.length ?? 0
    check(
      (tags[0]?.examCount ?? -1) >= visibleCount,
      'examCount của tag ≥ số đề hiện trên trang đầu khi lọc tag đó (đề ẩn không làm tăng)',
    )
  }

  console.log('\n══ 4-5) practice-start part=5: đúng 30 câu, không lộ đáp án ══')
  let attemptPart5 = ''
  {
    const r = await start({ examId: exam.examId, scope: 'part', parts: [5] }, tokenA)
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

  console.log('\n══ 6) practice-submit part=5: lọc đúng phạm vi, Part 6 KHÔNG lọt ══')
  {
    const answers: Record<string, string> = {}
    for (let i = 0; i < 20; i++) answers[exam.byNo.get(101 + i)!] = exam.answerByNo.get(101 + i)!
    const strayQuestionId = exam.byNo.get(131)!
    answers[strayQuestionId] = exam.answerByNo.get(131)!

    const r = await submit({ practiceAttemptId: attemptPart5, answers }, tokenA)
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

  console.log('\n══ 7) practice-submit lại lượt đó → idempotent ══')
  {
    const first = await submit({ practiceAttemptId: attemptPart5, answers: {} }, tokenA)
    const submittedAtFirst = first.json?.submittedAt
    const again = await submit({
      practiceAttemptId: attemptPart5,
      answers: { [exam.byNo.get(101)!]: 'Z' },
    }, tokenA)
    check(again.json?.score?.rawCorrect === 20, 'nộp lại → rawCorrect KHÔNG đổi', String(again.json?.score?.rawCorrect))
    check(again.json?.submittedAt === submittedAtFirst, 'submittedAt KHÔNG đổi')
  }

  console.log('\n══ 8) practice-start part=5 lần nữa → attempt MỚI ══')
  {
    const r = await start({ examId: exam.examId, scope: 'part', parts: [5] }, tokenA)
    check(r.status === 200, 'HTTP 200', String(r.status))
    check(
      typeof r.json?.practiceAttemptId === 'string' && r.json?.practiceAttemptId !== attemptPart5,
      'practiceAttemptId KHÁC lượt đã nộp — làm lại vô hạn',
      String(r.json?.practiceAttemptId),
    )
  }

  console.log('\n══ 9) practice-start/submit scope=full: 200 câu, total tra bảng ══')
  {
    const r = await start({ examId: exam.examId, scope: 'full' }, tokenA)
    check(r.status === 200, 'HTTP 200', String(r.status))
    const attemptFull = String(r.json?.practiceAttemptId ?? '')
    const questions = r.json?.questions ?? []
    check(questions.length === 200, 'ĐẾM: scope=full trả đúng 200 câu', String(questions.length))

    const answers: Record<string, string> = {}
    for (const [no, id] of exam.byNo) answers[id] = exam.answerByNo.get(no)!

    const sr = await submit({ practiceAttemptId: attemptFull, answers }, tokenA)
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

  console.log('\n══ 10) practice-submit bằng token của em KHÁC → 403 ══')
  {
    const r = await submit({ practiceAttemptId: attemptPart5, answers: {} }, tokenB)
    check(r.status === 403, 'HTTP 403', String(r.status))
    check(r.json?.error === 'invalid_identity', 'invalid_identity', String(r.json?.error))
  }

  console.log('\n══ 11) practice-start trên đề ĐÃ ẨN → practice_closed ══')
  {
    const r = await start({ examId: closedExam.examId, scope: 'full' }, tokenA)
    check(r.status === 403, 'HTTP 403', String(r.status))
    check(r.json?.error === 'practice_closed', 'practice_closed', String(r.json?.error))
  }

  console.log('\n══ 12) ẩn đề giữa lúc đang làm → vẫn nộp được ══')
  {
    const started = await start({ examId: exam.examId, scope: 'part', parts: [6] }, tokenA)
    check(started.status === 200, 'mở lượt part=6 lúc còn hiện → 200', String(started.status))
    const attemptPart6 = String(started.json?.practiceAttemptId ?? '')

    await admin.from('exams').update({ is_disabled: true }).eq('id', exam.examId)

    const answers: Record<string, string> = {}
    for (let i = 0; i < 16; i++) answers[exam.byNo.get(131 + i)!] = exam.answerByNo.get(131 + i)!
    const r = await submit({ practiceAttemptId: attemptPart6, answers }, tokenA)
    check(r.status === 200, 'is_disabled=true GIỮA lượt → nộp VẪN 200', String(r.status))
    check(r.json?.score?.rawTotal === 16, 'rawTotal = 16 (PART_SPEC[6].count)', String(r.json?.score?.rawTotal))
    check(r.json?.score?.rawCorrect === 16, 'rawCorrect = 16 (trả lời đúng hết)', String(r.json?.score?.rawCorrect))
  }

  console.log('\n══ harness tự kiểm ══')
  check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
} finally {
  await cleanupScoreConversion(admin, scoresBefore)
  await accounts.cleanup()
  await cleanupExam(admin, exam.examId)
  await cleanupExam(admin, closedExam.examId)
}

process.exit(h.summary('luồng luyện tập đúng từ đầu tới cuối'))
