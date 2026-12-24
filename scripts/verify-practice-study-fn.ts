import { createClient } from '@supabase/supabase-js'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'
import { cleanupExam, getTeacherId, postFunction } from './lib/exam-fixtures.ts'
import { answersFor, buildStudyExam, makeStudyStudents, STUDY_TRANSCRIPT } from './lib/study-fixtures.ts'

const env = readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } })
const h = makeHarness()
const check = h.want
const STUDY = `${env.apiUrl}/functions/v1/practice-study`

const call = (body: unknown) => postFunction(STUDY, body)
type J = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any -- loose response probing in a verify script

const teacherId = await getTeacherId(admin)
const students = makeStudyStudents(admin, env.apiUrl, teacherId)
const exam = await buildStudyExam(admin, teacherId, '[STUDY-FN] Đề chính')
const examOther = await buildStudyExam(admin, teacherId, '[STUDY-FN] Đề khác')

const countRows = async (table: string, studentId: string) =>
  (await admin.from(table).select('*', { count: 'exact', head: true }).eq('student_id', studentId)).count ?? -1

try {
  const a = await students.mk('A')
  const b = await students.mk('B')
  const base = { examId: exam.examId }

  console.log('\n══ token rác / thiếu → 403; đầu vào sai → 400 ══')
  for (const action of ['start', 'check', 'progress', 'reset']) {
    const r = await call({ action, identityToken: 'khong-phai-uuid', ...base, parts: [5] })
    check(r.status === 403 && r.json?.error === 'invalid_identity', `${action}: token rác → 403 invalid_identity`, String(r.status))
  }
  check((await call({ action: 'start', ...base, parts: [5] })).status === 403, 'start: thiếu token → 403')
  check((await call({ action: 'bogus', identityToken: a.token, ...base })).status === 400, 'action lạ → 400')
  check((await call({ action: 'start', identityToken: a.token, parts: [5] })).status === 400, 'thiếu examId → 400')
  check((await call({ action: 'start', identityToken: a.token, examId: 'x', parts: [5] })).status === 400, 'examId sai dạng → 400')
  for (const parts of [[], [9], ['5'], [1.5], 'x', null]) {
    const r = await call({ action: 'start', identityToken: a.token, ...base, parts })
    check(r.status === 400, `start parts=${JSON.stringify(parts)} → 400`, String(r.status))
  }
  check((await call({ action: 'start', identityToken: a.token, ...base, parts: [4] })).json?.error === 'bad_scope',
    'start part đề không có câu → 400 bad_scope')
  check((await call({ action: 'reset', identityToken: a.token, ...base, parts: [0] })).status === 400, 'reset parts sai → 400')

  console.log('\n══ start: payload SẠCH, chỉ nhóm còn câu chưa làm ══')
  const attemptsBefore = await countRows('practice_attempts', a.id)
  const s1 = await call({ action: 'start', identityToken: a.token, ...base, parts: [5, 3, 5], studentId: b.id })
  const sj = s1.json as J
  check(s1.status === 200, 'start 200', String(s1.status))
  check(!/correct_answer|"explanation"|"transcript"|STUDY-EXPL|STUDY-TRANSCRIPT/.test(s1.text),
    'payload start KHÔNG chứa correct_answer/explanation/transcript (đối chứng âm)')
  check(sj.session?.totalCount === 5 && sj.session?.doneCount === 0, 'session total 5, done 0', JSON.stringify(sj.session))
  check(JSON.stringify(sj.session?.parts) === '[3,5]', 'parts sort + bỏ trùng', JSON.stringify(sj.session?.parts))
  check(sj.groups?.length === 3 && sj.questions?.length === 5, '3 nhóm + 5 câu (Part 3 + Part 5)')
  check(sj.exam?.title === '[STUDY-FN] Đề chính' && sj.allDone === false, 'exam.title + allDone=false')
  check(sj.groups?.every((g: J) => 'image_path' in g && 'audio_path' in g), 'nhóm có image_path/audio_path')
  const sessionA = String(sj.session?.id ?? '')
  const { data: sessRow } = await admin.from('study_sessions').select('student_id').eq('id', sessionA).single()
  check(sessRow?.student_id === a.id, 'studentId trong body BỊ BỎ QUA: phiên thuộc em A (token), không phải em B')

  console.log('\n══ check: đáp án CHỈ của nhóm vừa kiểm ══')
  const g3Answers = answersFor(exam, [32, 33, 34], { 33: 'A' })
  const missing = await call({ action: 'check', identityToken: a.token, ...base, sessionId: sessionA, groupId: exam.groupIds.p3, answers: answersFor(exam, [32, 33]) })
  check(missing.status === 400 && missing.json?.error === 'bad_scope', 'thiếu câu của nhóm → 400 bad_scope', String(missing.status))
  const wrongGroup = await call({ action: 'check', identityToken: a.token, ...base, sessionId: sessionA, groupId: exam.groupIds.p2, answers: answersFor(exam, [7]) })
  check(wrongGroup.status === 400, 'nhóm ngoài parts của phiên → 400', String(wrongGroup.status))
  check((await call({ action: 'check', identityToken: a.token, ...base, sessionId: sessionA, groupId: exam.groupIds.p3, answers: g3Answers, elapsedSeconds: 'x' })).status === 400,
    'elapsedSeconds không phải số → 400')
  const tooMany = Object.fromEntries(Array.from({ length: 11 }, () => [crypto.randomUUID(), 'A']))
  check((await call({ action: 'check', identityToken: a.token, ...base, sessionId: sessionA, groupId: exam.groupIds.p3, answers: tooMany })).status === 400,
    'answers > 10 khoá → 400')
  check((await call({ action: 'check', identityToken: a.token, ...base, sessionId: sessionA, groupId: exam.groupIds.p3, answers: { [exam.qid.get(32)!]: 'E' } })).status === 400,
    'đáp án ngoài A-D → 400')

  const c1 = await call({ action: 'check', identityToken: a.token, ...base, sessionId: sessionA, groupId: exam.groupIds.p3, answers: g3Answers, elapsedSeconds: 42 })
  const cj = c1.json as J
  check(c1.status === 200, 'check 200', String(c1.status))
  check(cj.questions?.length === 3 && cj.questions.every((x: J) => typeof x.correct_answer === 'string' && typeof x.explanation === 'string'),
    'đối chứng DƯƠNG: check có correct_answer + explanation cho 3 câu')
  check(cj.transcript === STUDY_TRANSCRIPT, 'check trả transcript của nhóm vừa kiểm')
  check(cj.questions?.find((x: J) => x.id === exam.qid.get(33))?.is_correct === false, 'câu 33 chọn A → is_correct=false')
  check(!/STUDY-EXPL-10[12]|STUDY-EXPL-7\b/.test(c1.text), 'KHÔNG lộ giải thích của nhóm khác')
  check(cj.session?.done === 3 && cj.session?.total === 5 && cj.session?.correct === 2, 'session 3/5, đúng 2', JSON.stringify(cj.session))

  console.log('\n══ start lại: không trả nhóm đã xong; progress; reset ══')
  const s2 = await call({ action: 'start', identityToken: a.token, ...base, parts: [3, 5] })
  const s2j = s2.json as J
  check(s2j.session?.id === sessionA, 'tái dùng cùng phiên mở')
  check(s2j.groups?.length === 2 && s2j.questions?.length === 2 && s2j.session?.doneCount === 3, 'chỉ còn 2 nhóm Part 5, doneCount 3')
  check(!/correct_answer|"explanation"|"transcript"/.test(s2.text), 'payload start lần 2 vẫn sạch')
  const prog = await call({ action: 'progress', identityToken: a.token, ...base })
  const pj = prog.json as J
  check(pj.parts?.find((p: J) => p.part === 3)?.done === 3 && pj.parts?.find((p: J) => p.part === 5)?.done === 0, 'progress: Part 3 done 3, Part 5 done 0')

  const bs = await call({ action: 'start', identityToken: b.token, ...base, parts: [3] })
  const bSession = String((bs.json as J).session?.id ?? '')
  await call({ action: 'check', identityToken: b.token, ...base, sessionId: bSession, groupId: exam.groupIds.p3, answers: answersFor(exam, [32, 33, 34]) })

  console.log('\n══ phiên của em khác / đề khác → 403 gộp ══')
  const foreign = await call({ action: 'check', identityToken: a.token, ...base, sessionId: bSession, groupId: exam.groupIds.p3, answers: answersFor(exam, [32, 33, 34]) })
  check(foreign.status === 403 && foreign.json?.error === 'invalid_identity', 'sessionId của em B dùng token A → 403 invalid_identity', String(foreign.status))
  const crossExam = await call({ action: 'check', identityToken: a.token, examId: examOther.examId, sessionId: sessionA, groupId: examOther.groupIds.p3, answers: answersFor(examOther, [32, 33, 34]) })
  check(crossExam.status === 403, 'phiên của đề này gọi với examId đề khác → 403', String(crossExam.status))
  check((await call({ action: 'check', identityToken: a.token, ...base, sessionId: crypto.randomUUID(), groupId: exam.groupIds.p3, answers: g3Answers })).status === 403,
    'sessionId không tồn tại → 403')

  const rs = await call({ action: 'reset', identityToken: a.token, ...base, parts: [3] })
  const rj = rs.json as J
  check(rs.status === 200 && rj.deleted === 3, 'reset [3] xoá 3 đáp án', JSON.stringify(rj))
  check(rj.parts?.find((p: J) => p.part === 3)?.done === 0, 'reset trả tiến độ mới (Part 3 done 0)')
  const bProg = (await call({ action: 'progress', identityToken: b.token, ...base })).json as J
  check(bProg.parts?.find((p: J) => p.part === 3)?.done === 3, 'reset của A KHÔNG đụng hàng của B')
  const { data: closed } = await admin.from('study_sessions').select('closed_at').eq('id', sessionA).single()
  check(closed?.closed_at !== null, 'reset đóng phiên giao với Part 3')

  console.log('\n══ làm hết → allDone; không ghi practice_* ══')
  const s3 = await call({ action: 'start', identityToken: b.token, ...base, parts: [3] })
  check((s3.json as J).allDone === true && (s3.json as J).session === null && (s3.json as J).groups?.length === 0, 'start khi đã làm hết: allDone, session null, không nhóm')
  check((await countRows('practice_attempts', a.id)) === attemptsBefore && (await countRows('practice_attempts', b.id)) === 0,
    'Luyện tập KHÔNG ghi practice_attempts (practice_answers cần lượt nên cũng không có)')

  console.log('\n══ đề ẩn chặn MỌI action (kể cả reset) ══')
  await admin.from('exams').update({ is_disabled: true }).eq('id', exam.examId)
  const hidden: Array<[string, Record<string, unknown>]> = [
    ['start', { parts: [5] }],
    ['check', { sessionId: bSession, groupId: exam.groupIds.p3, answers: answersFor(exam, [32, 33, 34]) }],
    ['progress', {}],
    ['reset', { parts: [5] }],
  ]
  for (const [action, extra] of hidden) {
    const r = await call({ action, identityToken: b.token, ...base, ...extra })
    check(r.status === 403 && r.json?.error === 'practice_closed', `${action} trên đề ẩn → 403 practice_closed`, String(r.status))
  }
  await admin.from('exams').update({ is_disabled: false }).eq('id', exam.examId)

  console.log('\n══ studentId không đọc từ body ══')
  const fs = await import('node:fs/promises')
  for (const f of ['index', 'start-action', 'check-action', 'progress-action']) {
    const src = await fs.readFile(new URL(`../supabase/functions/practice-study/${f}.ts`, import.meta.url), 'utf8')
    check(!src.includes('body.studentId'), `${f}.ts: KHÔNG có "body.studentId"`)
  }

  console.log('\n══ harness tự kiểm ══')
  check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
} finally {
  await students.cleanup()
  for (const e of [exam, examOther]) {
    await admin.from('study_sessions').delete().eq('exam_id', e.examId)
    await cleanupExam(admin, e.examId)
  }
}

process.exit(h.summary('practice-study đúng — payload sạch, đáp án chỉ ở check, 403 gộp, đề ẩn chặn mọi action'))
