import { createClient } from '@supabase/supabase-js'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { FORGED_TOKEN, makeStudentAccounts } from './lib/account-fixtures.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'
import { cleanupExam, getTeacherId, postFunction } from './lib/exam-fixtures.ts'
import { answersFor, buildStudyExam } from './lib/study-fixtures.ts'

const env = readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } })
const h = makeHarness()
const check = h.want
const fn = (name: string) => `${env.apiUrl}/functions/v1/${name}`

type J = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any -- loose response probing in a verify script
const wrong = async (token: string, examId: string) =>
  (await postFunction(fn('practice-exam'), { action: 'wrong', examId }, token)) as { status: number; text: string; json: J | null }
const study = async (body: unknown, token: string) =>
  (await postFunction(fn('practice-study'), body, token)) as { status: number; text: string; json: J | null }

const teacherId = await getTeacherId(admin)
const students = makeStudentAccounts(admin, env, teacherId)
const exam = await buildStudyExam(admin, teacherId, '[WRONG-FN] Đề')

try {
  const a = await students.mk('Study Verify A')
  const b = await students.mk('Study Verify B')
  const ids = (r: { json: J | null }) => (r.json?.questions ?? []).map((q: J) => q.id as string).sort()

  console.log('\n══ cổng ══')
  check((await wrong(FORGED_TOKEN, exam.examId)).status === 403, 'token rác → 403')
  check((await wrong(a.token, 'x')).status === 400, 'examId sai dạng → 400')
  check((await wrong(a.token, crypto.randomUUID())).status === 404, 'đề không tồn tại → 404 exam_unavailable')
  const empty = await wrong(a.token, exam.examId)
  check(empty.status === 200 && empty.json?.questions.length === 0 && empty.json?.groups.length === 0, 'chưa làm gì → rỗng')

  console.log('\n══ Thi thử sai → có; câu bỏ trống không tính ══')
  const start = await postFunction(fn('practice-start'), { examId: exam.examId, scope: 'part', parts: [5] }, a.token)
  const attemptId = String(start.json?.practiceAttemptId ?? '')
  check(attemptId.length > 0, 'fixture: mở lượt Thi thử Part 5')
  const sub = await postFunction(fn('practice-submit'), { practiceAttemptId: attemptId, answers: answersFor(exam, [101], { 101: 'C' }) }, a.token)
  check(sub.status === 200, 'fixture: nộp 101=C (sai), bỏ trống 102', String(sub.status))
  const w1 = await wrong(a.token, exam.examId)
  check(JSON.stringify(ids(w1)) === JSON.stringify([exam.qid.get(101)]), 'chỉ câu 101 sai; câu bỏ trống 102 không tính')
  const q101 = w1.json?.questions[0] as J
  check(q101?.correct_answer === 'A' && q101?.explanation === 'STUDY-EXPL-101' && q101?.selected === 'C' && q101?.isCorrect === false,
    'câu sai kèm correct_answer, explanation, selected, isCorrect=false')
  check(w1.json?.groups.length === 1 && w1.json.groups[0].id === exam.groupIds.p5a && 'transcript' in w1.json.groups[0]
    && 'image_path' in w1.json.groups[0] && 'audio_path' in w1.json.groups[0], 'chỉ nhóm chứa câu sai, đúng shape ReviewGroup')
  check(!/STUDY-EXPL-102|STUDY-EXPL-32/.test(w1.text), 'không lộ giải thích câu không sai')

  console.log('\n══ Luyện tập trả đúng sau đó → mất; sai mới → hiện ══')
  const st = await study({ action: 'start', examId: exam.examId, parts: [5, 3] }, a.token)
  const sessionId = String(st.json?.session?.id ?? '')
  await study({ action: 'check', examId: exam.examId, sessionId, groupId: exam.groupIds.p5a, answers: answersFor(exam, [101]) }, a.token)
  const w2 = await wrong(a.token, exam.examId)
  check(w2.json?.questions.length === 0, 'trả lời đúng 101 ở Luyện tập (mới hơn) → rời danh sách')
  await study({ action: 'check', examId: exam.examId, sessionId, groupId: exam.groupIds.p3, answers: answersFor(exam, [32, 33, 34], { 33: 'A' }) }, a.token)
  const w3 = await wrong(a.token, exam.examId)
  check(JSON.stringify(ids(w3)) === JSON.stringify([exam.qid.get(33)]) && w3.json?.groups.length === 1 && w3.json.groups[0].id === exam.groupIds.p3,
    'sai 33 ở Luyện tập → chỉ câu 33 + nhóm Part 3')
  check(w3.json?.groups[0].transcript === 'STUDY-TRANSCRIPT-G3', 'nhóm sai kèm transcript (nội dung hiện tại, như tab Đáp án)')

  console.log('\n══ chấm lại theo đáp án HIỆN TẠI ══')
  await admin.from('questions').update({ correct_answer: 'A' }).eq('id', exam.qid.get(33)!)
  check((await wrong(a.token, exam.examId)).json?.questions.length === 0, 'GV sửa đáp án 33 thành A → câu tự rời danh sách')
  await admin.from('questions').update({ correct_answer: 'B' }).eq('id', exam.qid.get(33)!)
  check((await wrong(a.token, exam.examId)).json?.questions.length === 1, 'sửa lại thành B → quay lại')

  console.log('\n══ em khác / đề ẩn ══')
  const wb = await wrong(b.token, exam.examId)
  check(wb.status === 200 && wb.json?.questions.length === 0, 'em B không thấy câu sai của em A')
  await admin.from('exams').update({ is_disabled: true }).eq('id', exam.examId)
  const hidden = await wrong(a.token, exam.examId)
  check(hidden.status === 404 && hidden.json?.error === 'exam_unavailable', 'đề ẩn → 404 exam_unavailable', String(hidden.status))
  await admin.from('exams').update({ is_disabled: false }).eq('id', exam.examId)

  console.log('\n══ harness tự kiểm ══')
  check(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')
} finally {
  await students.cleanup()
  await admin.from('study_sessions').delete().eq('exam_id', exam.examId)
  await cleanupExam(admin, exam.examId)
}

process.exit(h.summary('practice-exam wrong đúng — chấm lại theo đáp án hiện tại, mới nhất thắng, đề ẩn 404'))
