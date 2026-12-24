import { createClient } from '@supabase/supabase-js'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'
import { buildExam, cleanupExam, getTeacherId, postFunction } from './lib/exam-fixtures.ts'
import {
  cleanupScoreConversion,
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
const START = `${env.apiUrl}/functions/v1/practice-start`
const SUBMIT = `${env.apiUrl}/functions/v1/practice-submit`
const HISTORY = `${env.apiUrl}/functions/v1/practice-history`

type JoinResponse = { identityToken?: string; studentName?: string }
type StartResponse = { practiceAttemptId?: string; error?: string }
type SubmitScore = {
  rawCorrect: number | null
  rawTotal: number | null
  scaledListening: number | null
  scaledReading: number | null
  total: number | null
}
type SubmitResponse = { score?: SubmitScore; error?: string }
type HistoryAttemptRow = {
  attempt_id: string
  exam_id: string
  exam_title: string
  scope: 'full' | 'part'
  parts: number[] | null
  started_at: string
  submitted_at: string | null
  raw_correct: number | null
  raw_total: number | null
  total_score: number | null
  duration_seconds: number | null
}
type StudySessionRow = {
  session_id: string
  exam_id: string
  exam_title: string
  parts: number[]
  total_count: number
  done_count: number
  correct_count: number
  created_at: string
  last_activity_at: string
  closed_at: string | null
}
type ListResponse = { attempts?: HistoryAttemptRow[]; studySessions?: StudySessionRow[]; error?: string }
type DetailQuestion = { id: string; part: number; correct_answer: string }
type DetailResponse = {
  examId?: string
  scope?: 'full' | 'part'
  parts?: number[] | null
  score?: SubmitScore
  submittedAt?: string | null
  durationSeconds?: number | null
  startedAt?: string
  questions?: DetailQuestion[]
  error?: string
  message?: string
}

async function typedPost<T>(url: string, body: unknown) {
  const r = await postFunction(url, body)
  return { status: r.status, text: r.text, json: r.json as T | null }
}

const join = (body: unknown) => typedPost<JoinResponse>(JOIN, body)
const start = (body: unknown) => typedPost<StartResponse>(START, body)
const submit = (body: unknown) => typedPost<SubmitResponse>(SUBMIT, body)
const list = (body: unknown) => typedPost<ListResponse>(HISTORY, { action: 'list', ...(body as object) })
const detail = (body: unknown) => typedPost<DetailResponse>(HISTORY, { action: 'detail', ...(body as object) })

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

const examMain = await buildExam(admin, teacherId, '[HISTORY-TEST] Đề chính', 30)

const examOther = await buildExam(admin, teacherId, '[HISTORY-TEST] Đề khác', 5)

const scoresBefore = await snapshotScoreConversion(admin)

try {
  await seedScoreConversion(admin)

  await mkStudent('Nguyen Van History A')
  await mkStudent('Tran Thi History B')

  const joinA = await join({ name: 'Nguyen Van History A' })
  const tokenA = String(joinA.json?.identityToken ?? '')
  check(tokenA.length > 0, 'em A có identityToken')

  const joinB = await join({ name: 'Tran Thi History B' })
  const tokenB = String(joinB.json?.identityToken ?? '')
  check(tokenB.length > 0, 'em B có identityToken')

  const startA1 = await start({ identityToken: tokenA, examId: examMain.examId, scope: 'part', parts: [5] })
  const attemptA1 = String(startA1.json?.practiceAttemptId ?? '')
  const answersA1: Record<string, string> = {}
  for (let i = 0; i < 30; i++) answersA1[examMain.byNo.get(101 + i)!] = examMain.answerByNo.get(101 + i)!
  const submitA1 = await submit({ identityToken: tokenA, practiceAttemptId: attemptA1, answers: answersA1 })
  check(submitA1.status === 200, 'fixture: em A nộp examMain thành công', String(submitA1.status))

  const startA2 = await start({ identityToken: tokenA, examId: examOther.examId, scope: 'full' })
  const attemptA2 = String(startA2.json?.practiceAttemptId ?? '')
  const submitA2 = await submit({ identityToken: tokenA, practiceAttemptId: attemptA2, answers: {} })
  check(submitA2.status === 200, 'fixture: em A nộp examOther thành công', String(submitA2.status))

  const startB1 = await start({ identityToken: tokenB, examId: examMain.examId, scope: 'part', parts: [5] })
  const attemptB1 = String(startB1.json?.practiceAttemptId ?? '')
  const submitB1 = await submit({ identityToken: tokenB, practiceAttemptId: attemptB1, answers: {} })
  check(submitB1.status === 200, 'fixture: em B nộp examMain thành công', String(submitB1.status))

  const startBUnsubmitted = await start({
    identityToken: tokenB, examId: examOther.examId, scope: 'full',
  })
  const attemptBUnsubmitted = String(startBUnsubmitted.json?.practiceAttemptId ?? '')
  check(attemptBUnsubmitted.length > 0, 'fixture: em B có lượt CHƯA NỘP trên examOther')

  console.log('\n══ (a) list của em A KHÔNG chứa attempt_id của em B ══')
  {
    const r = await list({ identityToken: tokenA })
    check(r.status === 200, 'HTTP 200', String(r.status))
    const ids = (r.json?.attempts ?? []).map((a) => a.attempt_id)
    check(ids.includes(attemptA1), 'list em A CÓ attempt_id của chính em A (examMain)')
    check(ids.includes(attemptA2), 'list em A CÓ attempt_id của chính em A (examOther)')
    check(!ids.includes(attemptB1), 'list em A KHÔNG chứa attempt_id của em B')
    check(!ids.includes(attemptBUnsubmitted), 'list em A KHÔNG chứa lượt (chưa nộp) của em B')
  }

  console.log('\n══ (b) detail lượt em B bằng token em A → 403 ══')
  let garbageDetailText = ''
  {
    const r = await detail({ identityToken: tokenA, practiceAttemptId: attemptB1 })
    check(r.status === 403, 'HTTP 403', String(r.status))
    check(r.json?.error === 'invalid_identity', 'error = invalid_identity', String(r.json?.error))
    garbageDetailText = r.text
  }

  console.log('\n══ (c) payload detail CÓ correct_answer, ĐÚNG phạm vi đã luyện ══')
  {
    const r = await detail({ identityToken: tokenA, practiceAttemptId: attemptA1 })
    check(r.status === 200, 'HTTP 200', String(r.status))
    check(r.json?.scope === 'part', 'scope = "part"', String(r.json?.scope))
    check(JSON.stringify(r.json?.parts) === JSON.stringify([5]), 'parts = [5]', JSON.stringify(r.json?.parts))
    const questions = r.json?.questions ?? []
    check(questions.length === 30, 'ĐÚNG 30 câu (đếm, không chỉ grep) — luyện Part 5 nhận 30, không 200', String(questions.length))
    check(questions.every((q) => q.part === 5), 'MỌI câu đều thuộc Part 5, không lệch part khác')
    check(questions.every((q) => typeof q.correct_answer === 'string'), 'MỌI câu đều có correct_answer (đúng thiết kế)')
    check(typeof r.json?.durationSeconds === 'number', 'có durationSeconds (số)', String(r.json?.durationSeconds))
    check(typeof r.json?.startedAt === 'string', 'có startedAt')
    check(r.json?.examId === examMain.examId, 'có examId = đề của lượt', String(r.json?.examId))
  }

  console.log('\n══ (d) list kèm examId chỉ trả lượt của đề đó ══')
  {
    const r = await list({ identityToken: tokenA, examId: examMain.examId })
    check(r.status === 200, 'HTTP 200', String(r.status))
    const attempts = r.json?.attempts ?? []
    check(attempts.length > 0, 'có ít nhất 1 lượt trả về')
    check(attempts.every((a) => a.exam_id === examMain.examId), 'MỌI lượt đều thuộc examMain')
    check(!attempts.some((a) => a.attempt_id === attemptA2), 'lượt của examOther KHÔNG lọt vào (dù cùng em A)')

    const badExamId = await list({ identityToken: tokenA, examId: 'khong-phai-uuid' })
    check(badExamId.status === 400, 'examId sai dạng → 400', String(badExamId.status))
  }

  console.log('\n══ (e) token rác → 403 ══')
  {
    const listGarbage = await list({ identityToken: 'khong-phai-uuid' })
    check(listGarbage.status === 403, 'list: token rác → 403', String(listGarbage.status))
    check(listGarbage.json?.error === 'invalid_identity', 'list: error = invalid_identity')

    const detailGarbage = await detail({ identityToken: 'khong-phai-uuid', practiceAttemptId: attemptA1 })
    check(detailGarbage.status === 403, 'detail: token rác → 403', String(detailGarbage.status))
    check(detailGarbage.json?.error === 'invalid_identity', 'detail: error = invalid_identity')

    const missingToken = await list({})
    check(missingToken.status === 403, 'thiếu identityToken → 403', String(missingToken.status))

    const detailUnsubmitted = await detail({ identityToken: tokenB, practiceAttemptId: attemptBUnsubmitted })
    check(detailUnsubmitted.status === 403, 'detail lượt CHƯA NỘP → 403', String(detailUnsubmitted.status))
    check(detailUnsubmitted.text === garbageDetailText, 'CÙNG message với các lý do từ chối khác (gộp làm một)')
  }

  console.log('\n══ (f) bật is_disabled KHÔNG chặn detail của lượt ĐÃ NỘP ══')
  {
    await admin.from('exams').update({ is_disabled: true }).eq('id', examMain.examId)
    const r = await detail({ identityToken: tokenA, practiceAttemptId: attemptA1 })
    check(r.status === 200, 'detail VẪN 200 sau khi bật is_disabled (quyết định đã chốt)', String(r.status))
    check((r.json?.questions ?? []).length === 30, 'payload vẫn nguyên vẹn 30 câu')

    const listAfterToggle = await list({ identityToken: tokenA, examId: examMain.examId })
    check(listAfterToggle.status === 200, 'list VẪN 200 sau khi bật is_disabled', String(listAfterToggle.status))

    await admin.from('exams').update({ is_disabled: false }).eq('id', examMain.examId)
  }

  console.log('\n══ (g) detail.score KHỚP TỪNG field với score lúc practice-submit ══')
  {
    const fromSubmit = submitA1.json?.score
    const r = await detail({ identityToken: tokenA, practiceAttemptId: attemptA1 })
    const fromDetail = r.json?.score
    check(typeof fromSubmit === 'object' && fromSubmit !== null, 'submit trả có score')
    check(typeof fromDetail === 'object' && fromDetail !== null, 'detail trả có score')
    check(fromSubmit?.rawCorrect === fromDetail?.rawCorrect, 'rawCorrect khớp', `${fromSubmit?.rawCorrect} vs ${fromDetail?.rawCorrect}`)
    check(fromSubmit?.rawTotal === fromDetail?.rawTotal, 'rawTotal khớp', `${fromSubmit?.rawTotal} vs ${fromDetail?.rawTotal}`)
    check(
      fromSubmit?.scaledListening === fromDetail?.scaledListening,
      'scaledListening khớp',
      `${fromSubmit?.scaledListening} vs ${fromDetail?.scaledListening}`,
    )
    check(
      fromSubmit?.scaledReading === fromDetail?.scaledReading,
      'scaledReading khớp',
      `${fromSubmit?.scaledReading} vs ${fromDetail?.scaledReading}`,
    )
    check(fromSubmit?.total === fromDetail?.total, 'total khớp', `${fromSubmit?.total} vs ${fromDetail?.total}`)
    check(
      JSON.stringify(fromSubmit) === JSON.stringify(fromDetail),
      'toàn bộ object score GIỐNG NHAU TỪNG BYTE (JSON.stringify)',
      `${JSON.stringify(fromSubmit)} vs ${JSON.stringify(fromDetail)}`,
    )
  }

  console.log('\n══ (h) list KHÔNG vượt 200 dòng khi seed > 200 lượt, sắp started_at desc ══')
  {
    const studentBulkId = await mkStudent('HS History Bulk Limit')
    const joinBulk = await join({ name: 'HS History Bulk Limit' })
    const tokenBulk = String(joinBulk.json?.identityToken ?? '')

    const BULK_COUNT = 205
    const now = Date.now()
    const bulkRows = Array.from({ length: BULK_COUNT }, (_, i) => ({
      exam_id: examMain.examId,
      student_id: studentBulkId,
      scope: 'full' as const,
      parts: null,
      started_at: new Date(now - i * 60_000).toISOString(),
      submitted_at: new Date(now - i * 60_000 + 1_000).toISOString(),
      raw_correct: 1,
      raw_total: 31,
    }))
    const { error: bulkError } = await admin.from('practice_attempts').insert(bulkRows)
    if (bulkError) throw new Error(`seed bulk practice_attempts thất bại: ${bulkError.message}`)

    const r = await list({ identityToken: tokenBulk })
    check(r.status === 200, 'HTTP 200', String(r.status))
    const attempts = r.json?.attempts ?? []
    check(attempts.length === 200, 'list KHÔNG vượt 200 dòng dù seed 205 lượt', String(attempts.length))

    const startedAtMs = attempts.map((a) => new Date(a.started_at).getTime())
    const isDescending = startedAtMs.every((t, idx) => idx === 0 || startedAtMs[idx - 1] >= t)
    check(isDescending, 'list sắp xếp started_at DESC')

    const oldestKept = Math.min(...startedAtMs)
    const oldest5CutoffMs = now - 200 * 60_000
    check(oldestKept >= oldest5CutoffMs, '200 dòng giữ lại là 200 dòng MỚI NHẤT, không phải 200 dòng bất kỳ')
  }

  console.log('\n══ (i) list sắp theo submitted_at desc (nulls last), không còn theo started_at ══')
  {
    await mkStudent('HS History KI6 Order')
    const joinOrder = await join({ name: 'HS History KI6 Order' })
    const tokenOrder = String(joinOrder.json?.identityToken ?? '')

    const startA = await start({ identityToken: tokenOrder, examId: examMain.examId, scope: 'part', parts: [5] })
    const attemptOrderA = String(startA.json?.practiceAttemptId ?? '')
    const { error: backdateError } = await admin
      .from('practice_attempts')
      .update({ started_at: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString() })
      .eq('id', attemptOrderA)
    if (backdateError) throw new Error(`backdate started_at thất bại: ${backdateError.message}`)
    const submitA = await submit({ identityToken: tokenOrder, practiceAttemptId: attemptOrderA, answers: {} })
    check(submitA.status === 200, 'fixture (i): lượt A (mở 10 ngày trước) nộp thành công', String(submitA.status))

    const startB = await start({ identityToken: tokenOrder, examId: examMain.examId, scope: 'full' })
    const attemptOrderB = String(startB.json?.practiceAttemptId ?? '')
    check(attemptOrderB.length > 0, 'fixture (i): lượt B mở, còn dở (không nộp)')

    const r = await list({ identityToken: tokenOrder })
    check(r.status === 200, 'HTTP 200', String(r.status))
    const ids = (r.json?.attempts ?? []).map((a) => a.attempt_id)
    const idxA = ids.indexOf(attemptOrderA)
    const idxB = ids.indexOf(attemptOrderB)
    check(idxA !== -1 && idxB !== -1, 'cả hai lượt A và B đều có trong list')
    check(
      idxA < idxB,
      'lượt A (mở lâu, vừa NỘP) đứng TRƯỚC lượt B (mở gần đây, CÒN DỞ) — sắp theo submitted_at, không theo started_at',
      `idxA=${idxA}, idxB=${idxB}`,
    )

    const rowB = (r.json?.attempts ?? []).find((a) => a.attempt_id === attemptOrderB)
    check(rowB?.duration_seconds === null, 'lượt B (chưa nộp) → duration_seconds NULL', String(rowB?.duration_seconds))
  }

  console.log('\n══ (j) studySessions: của chính em, kể cả đề ẩn, lọc examId ══')
  {
    const sessionRows = (examId: string, studentId: string, n: number) =>
      Array.from({ length: n }, (_, i) => ({
        student_id: studentId, exam_id: examId, parts: [5], total_count: 30, done_count: i, correct_count: 0,
        last_activity_at: new Date(Date.now() - i * 60_000).toISOString(),
        closed_at: i === 0 ? null : new Date().toISOString(),
      }))
    const studentIdA = (await admin.from('practice_identity_tokens').select('student_id').eq('token', tokenA).single()).data!.student_id as string
    const studentIdB = (await admin.from('practice_identity_tokens').select('student_id').eq('token', tokenB).single()).data!.student_id as string
    const { data: mine, error: mineErr } = await admin.from('study_sessions').insert(sessionRows(examMain.examId, studentIdA, 3)).select('id')
    if (mineErr) throw new Error(`seed study_sessions thất bại: ${mineErr.message}`)
    const { data: other } = await admin.from('study_sessions').insert(sessionRows(examOther.examId, studentIdA, 1)).select('id')
    const { data: theirs } = await admin.from('study_sessions').insert(sessionRows(examMain.examId, studentIdB, 1)).select('id')

    const r = await list({ identityToken: tokenA })
    const sessions = r.json?.studySessions ?? []
    const ids = sessions.map((s) => s.session_id)
    check(r.status === 200, 'HTTP 200', String(r.status))
    check(mine!.every((m) => ids.includes(m.id)) && ids.includes(other![0].id), 'list em A có đủ 4 phiên của chính em (2 đề)')
    check(!ids.includes(theirs![0].id), 'list em A KHÔNG chứa phiên của em B')
    const s0 = sessions.find((s) => s.session_id === mine![0].id)
    check(s0?.exam_title === '[HISTORY-TEST] Đề chính' && JSON.stringify(s0?.parts) === '[5]' && s0?.total_count === 30,
      'phiên có exam_title, parts, total_count đúng shape StudySessionRow')
    check(['session_id', 'exam_id', 'exam_title', 'parts', 'total_count', 'done_count', 'correct_count', 'created_at', 'last_activity_at', 'closed_at']
      .every((k) => s0 !== undefined && k in s0), 'đủ 10 trường của StudySessionRow')
    const times = sessions.map((s) => Date.parse(s.last_activity_at))
    check(times.every((t, i) => i === 0 || times[i - 1] >= t), 'studySessions sắp last_activity_at DESC')

    const filtered = await list({ identityToken: tokenA, examId: examMain.examId })
    check((filtered.json?.studySessions ?? []).length === 3 && (filtered.json?.studySessions ?? []).every((s) => s.exam_id === examMain.examId),
      'lọc examId: chỉ phiên của đề đó')

    await admin.from('exams').update({ is_disabled: true }).eq('id', examMain.examId)
    const hiddenList = await list({ identityToken: tokenA, examId: examMain.examId })
    check(hiddenList.status === 200 && (hiddenList.json?.studySessions ?? []).length === 3,
      'đề is_disabled=true: studySessions VẪN liệt kê (luật lịch sử)')
    await admin.from('exams').update({ is_disabled: false }).eq('id', examMain.examId)

    // Closed sessions: the partial unique index only covers open ones, so duplicates are fine here.
    const bulkId = await mkStudent('HS History Study Cap')
    const bulkJoin = await join({ name: 'HS History Study Cap' })
    const { error: bulkErr } = await admin.from('study_sessions').insert(
      Array.from({ length: 205 }, (_, i) => ({
        student_id: bulkId, exam_id: examMain.examId, parts: [5], total_count: 1, done_count: 1, correct_count: 1,
        last_activity_at: new Date(Date.now() - i * 1000).toISOString(), closed_at: new Date().toISOString(),
      })),
    )
    if (bulkErr) throw new Error(`seed bulk study_sessions thất bại: ${bulkErr.message}`)
    const capped = await list({ identityToken: String(bulkJoin.json?.identityToken ?? '') })
    check((capped.json?.studySessions ?? []).length === 200, 'studySessions không vượt 200 dòng dù seed 205',
      String((capped.json?.studySessions ?? []).length))
  }

  console.log('\n══ Không có student_id nào đọc từ body request ══')
  {
    const listSrc = await import('node:fs/promises').then((fs) =>
      fs.readFile(new URL('../supabase/functions/practice-history/list-action.ts', import.meta.url), 'utf8'),
    )
    const detailSrc = await import('node:fs/promises').then((fs) =>
      fs.readFile(new URL('../supabase/functions/practice-history/detail-action.ts', import.meta.url), 'utf8'),
    )
    const indexSrc = await import('node:fs/promises').then((fs) =>
      fs.readFile(new URL('../supabase/functions/practice-history/index.ts', import.meta.url), 'utf8'),
    )
    for (const [name, src] of [['index.ts', indexSrc], ['list-action.ts', listSrc], ['detail-action.ts', detailSrc]] as const) {
      check(!src.includes('body.studentId'), `${name}: KHÔNG có "body.studentId"`)
    }
  }

  console.log('\n══ harness tự kiểm ══')
  check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
} finally {
  await cleanupScoreConversion(admin, scoresBefore)
  for (const id of studentIds) await admin.from('students').delete().eq('id', id)
  await cleanupExam(admin, examMain.examId)
  await cleanupExam(admin, examOther.examId)
}

process.exit(h.summary('practice-history đúng — list/detail an toàn, score một nguồn duy nhất'))
