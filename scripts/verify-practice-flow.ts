import { createClient } from '@supabase/supabase-js'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'
import { clearJoinFailures } from './lib/join-throttle-fixtures.ts'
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
await clearJoinFailures(admin)
const check = h.want

const JOIN = `${env.apiUrl}/functions/v1/practice-join`
const HUB = `${env.apiUrl}/functions/v1/practice-hub`
const START = `${env.apiUrl}/functions/v1/practice-start`
const SUBMIT = `${env.apiUrl}/functions/v1/practice-submit`

type JoinResponse = { identityToken?: string; studentName?: string; error?: string }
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
async function typedPost<T>(url: string, body: unknown) {
  const r = await postFunction(url, body)
  return { status: r.status, text: r.text, json: r.json as T | null }
}

const join = (body: unknown) => typedPost<JoinResponse>(JOIN, body)
const hub = (body: unknown) => typedPost<HubResponse>(HUB, body)
const start = (body: unknown) => typedPost<StartResponse>(START, body)
const submit = (body: unknown) => typedPost<SubmitResponse>(SUBMIT, body)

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

const exam = await buildFullExam(admin, teacherId, '[PRACTICE-FLOW] Đề đủ 200 câu')

const closedExam = await buildExam(admin, teacherId, '[PRACTICE-FLOW] Đã ẩn', 2)
await admin.from('exams').update({ is_disabled: true }).eq('id', closedExam.examId)

const scoresBefore = await snapshotScoreConversion(admin)

try {
  await seedScoreConversion(admin)

  const studentAId = await mkStudent('Practice Flow A')
  await mkStudent('Practice Flow B')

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

  console.log('\n══ 3) practice-hub: đề đang hiện thì có, đề đã ẩn thì không ══')
  {
    const r = await hub({ identityToken: tokenA })
    check(r.status === 200, 'HTTP 200', String(r.status))
    const ids = (r.json?.exams ?? []).map((e) => e.id)
    check(ids.includes(exam.examId), 'đề is_disabled=false → CÓ trong hub')
    check(!ids.includes(closedExam.examId), 'đề is_disabled=true → KHÔNG có trong hub')

    const tags = r.json?.tags ?? []
    check(
      tags.length > 0 && tags.every((t) => typeof t.examCount === 'number' && t.examCount >= 0),
      'mọi tag có examCount là số ≥ 0',
    )
    const visibleCount = (await hub({ identityToken: tokenA, tagId: tags[0]?.id })).json?.exams?.length ?? 0
    check(
      (tags[0]?.examCount ?? -1) >= visibleCount,
      'examCount của tag ≥ số đề hiện trên trang đầu khi lọc tag đó (đề ẩn không làm tăng)',
    )
  }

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

  console.log('\n══ 6) practice-submit part=5: lọc đúng phạm vi, Part 6 KHÔNG lọt ══')
  {
    const answers: Record<string, string> = {}
    for (let i = 0; i < 20; i++) answers[exam.byNo.get(101 + i)!] = exam.answerByNo.get(101 + i)!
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

  console.log('\n══ 9) practice-start/submit scope=full: 200 câu, total tra bảng ══')
  {
    const r = await start({ identityToken: tokenA, examId: exam.examId, scope: 'full' })
    check(r.status === 200, 'HTTP 200', String(r.status))
    const attemptFull = String(r.json?.practiceAttemptId ?? '')
    const questions = r.json?.questions ?? []
    check(questions.length === 200, 'ĐẾM: scope=full trả đúng 200 câu', String(questions.length))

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

  console.log('\n══ 10) practice-submit bằng identityToken của em KHÁC → 403 ══')
  {
    const r = await submit({ identityToken: tokenB, practiceAttemptId: attemptPart5, answers: {} })
    check(r.status === 403, 'HTTP 403', String(r.status))
    check(r.json?.error === 'invalid_identity', 'invalid_identity', String(r.json?.error))
  }

  console.log('\n══ 11) practice-start trên đề ĐÃ ẨN → practice_closed ══')
  {
    const r = await start({ identityToken: tokenA, examId: closedExam.examId, scope: 'full' })
    check(r.status === 403, 'HTTP 403', String(r.status))
    check(r.json?.error === 'practice_closed', 'practice_closed', String(r.json?.error))
  }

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

  console.log('\n══ 13) practice-join tên lạ → name_not_in_roster ══')
  {
    const r = await join({ name: 'Practice Flow Khong Ton Tai' })
    check(r.status === 404, 'HTTP 404', String(r.status))
    check(r.json?.error === 'name_not_in_roster', 'name_not_in_roster', String(r.json?.error))
    check(!r.text.includes('Practice Flow A'), 'message KHÔNG liệt kê tên nào trong roster')
    check(!r.text.includes('Practice Flow B'), 'message KHÔNG gợi ý tên gần giống')
  }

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
