/**
 * Test Edge Function `teacher-attempt-detail` (phase 05) — GV xem chi tiết một
 * lượt luyện tập/dictation của học sinh mình sở hữu. CLAUDE.md §8 mục 3.
 *
 * BỐN THỨ FILE NÀY BẢO VỆ:
 *
 *   1. GV sở hữu học sinh → payload CÓ `correct_answer` (kind=practice) /
 *      `markedText`+`answers` (kind=dictation), y hệt payload học sinh nhận.
 *   2. GV KHÔNG sở hữu học sinh (kể cả lượt/học sinh không tồn tại) → 403 gộp
 *      MỘT thông điệp, không phân biệt lý do (§2 NEVER #7).
 *   3. Lượt luyện tập CHƯA NỘP (bỏ dở) → 403, dù đúng GV sở hữu.
 *   4. Không có JWT → 401. `kind` sai/`attemptId` không phải UUID → 400.
 *
 * Chạy: npx tsx scripts/verify-teacher-attempt-detail.ts (cần Supabase local đang chạy)
 */
import { createClient } from '@supabase/supabase-js'
import { buildExam, cleanupExam } from './lib/exam-fixtures.ts'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

const env = readLocalSupabaseEnv()
const FN = `${env.apiUrl}/functions/v1/teacher-attempt-detail`
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

async function mkTeacher(email: string): Promise<{ id: string; token: string }> {
  const password = 'verify-only-not-a-real-account'
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
  if (error || !data.user) throw new Error(`tạo GV ${email} thất bại: ${error?.message}`)

  const anon = createClient(env.apiUrl, env.anonKey, { auth: { persistSession: false } })
  const { data: signIn, error: signInError } = await anon.auth.signInWithPassword({ email, password })
  if (signInError || !signIn.session) throw new Error(`đăng nhập ${email} thất bại: ${signInError?.message}`)

  return { id: data.user.id, token: signIn.session.access_token }
}

async function callDetail(kind: unknown, attemptId: unknown, token?: string) {
  const res = await fetch(FN, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ kind, attemptId }),
  })
  const text = await res.text()
  let json: Record<string, unknown> | null = null
  try {
    json = JSON.parse(text)
  } catch {
    /* caller kiểm status */
  }
  return { status: res.status, json }
}

// ── Fixture ────────────────────────────────────────────────────────────────
const teacherA = await mkTeacher(`gv-a-attempt-detail-${Date.now()}@test.local`)
const teacherB = await mkTeacher(`gv-b-attempt-detail-${Date.now()}@test.local`)

const exam = await buildExam(admin, teacherA.id, '[TEACHER-ATTEMPT-DETAIL] De', 2)
const q101 = exam.byNo.get(101) as string
const answer101 = exam.answerByNo.get(101) as string

const { data: student, error: studentError } = await admin
  .from('students')
  .insert({ full_name: 'HS fixture verify-teacher-attempt-detail', created_by: teacherA.id })
  .select('id')
  .single()
if (studentError || !student) throw new Error(`tạo học sinh thất bại: ${studentError?.message}`)
const studentId = student.id as string

// Lượt luyện tập ĐÃ NỘP — payload phải có correct_answer.
const { data: submittedAttempt, error: submittedError } = await admin
  .from('practice_attempts')
  .insert({
    exam_id: exam.examId, student_id: studentId, scope: 'full',
    submitted_at: new Date().toISOString(), raw_correct: 1, raw_total: 2, duration_seconds: 60,
  })
  .select('id')
  .single()
if (submittedError || !submittedAttempt) throw new Error(`tạo lượt đã nộp thất bại: ${submittedError?.message}`)
const submittedId = submittedAttempt.id as string

await admin.from('practice_answers').insert({
  attempt_id: submittedId, question_id: q101, selected: answer101, is_correct: true,
})

// Lượt luyện tập CHƯA NỘP (bỏ dở) — cùng em, cùng đề nhưng scope khác để không
// đụng partial unique `practice_attempts_open_uniq` của lượt đã nộp ở trên.
const { data: draftAttempt, error: draftError } = await admin
  .from('practice_attempts')
  .insert({ exam_id: exam.examId, student_id: studentId, scope: 'part', parts: [5] })
  .select('id')
  .single()
if (draftError || !draftAttempt) throw new Error(`tạo lượt bỏ dở thất bại: ${draftError?.message}`)
const draftId = draftAttempt.id as string

// Lượt dictation — `dictation_attempts` không có trạng thái "đang dở" (CLAUDE.md
// §4), mọi hàng chèn thẳng đều coi như đã nộp.
const { data: group, error: groupError } = await admin
  .from('question_groups')
  .insert({ exam_id: exam.examId, part: 2, order_index: 999, transcript: 'Hello there friend' })
  .select('id')
  .single()
if (groupError || !group) throw new Error(`tạo group thất bại: ${groupError?.message}`)

const { data: dictationAttempt, error: dictationError } = await admin
  .from('dictation_attempts')
  .insert({
    student_id: studentId, exam_id: exam.examId, group_id: group.id as string,
    blank_source: 'auto', marked_text: 'Hello [there] friend', answers: ['there'],
    blanks_total: 1, correct_count: 1, duration_seconds: 30,
  })
  .select('id')
  .single()
if (dictationError || !dictationAttempt) throw new Error(`tạo lượt dictation thất bại: ${dictationError?.message}`)
const dictationId = dictationAttempt.id as string

// ── 1. GV A sở hữu → payload đầy đủ ──────────────────────────────────────────
console.log('\n══ GV A sở hữu HS → payload đầy đủ ══')
{
  const r = await callDetail('practice', submittedId, teacherA.token)
  want(r.status === 200, 'practice đã nộp → 200', `status ${r.status} — ${JSON.stringify(r.json)}`)
  const questions = (r.json?.questions ?? []) as { id: string; correct_answer?: string }[]
  const q = questions.find((qq) => qq.id === q101)
  want(q?.correct_answer === answer101, 'payload practice CÓ correct_answer đúng của câu 101',
    String(q?.correct_answer))
  want(typeof r.json?.score === 'object' && r.json?.score !== null, 'payload practice có field score')

  const rd = await callDetail('dictation', dictationId, teacherA.token)
  want(rd.status === 200, 'dictation → 200', `status ${rd.status} — ${JSON.stringify(rd.json)}`)
  want(rd.json?.markedText === 'Hello [there] friend', 'payload dictation có markedText đúng snapshot')
  want(Array.isArray(rd.json?.answers), 'payload dictation có answers (mảng)')
  want(typeof rd.json?.examTitle === 'string' && rd.json.examTitle !== '', 'payload dictation có examTitle')
}

// ── 2. GV B KHÔNG sở hữu HS → 403 gộp ────────────────────────────────────────
console.log('\n══ GV B KHÔNG sở hữu HS → 403 gộp ══')
{
  const rp = await callDetail('practice', submittedId, teacherB.token)
  want(rp.status === 403, 'GV B đọc lượt practice của HS GV A → 403', `status ${rp.status}`)
  want(rp.json?.error === 'forbidden', 'error = forbidden', String(rp.json?.error))

  const rd = await callDetail('dictation', dictationId, teacherB.token)
  want(rd.status === 403, 'GV B đọc lượt dictation của HS GV A → 403', `status ${rd.status}`)
}

// ── 3. Lượt CHƯA NỘP → 403 dù đúng GV sở hữu ─────────────────────────────────
console.log('\n══ Lượt luyện tập bỏ dở → 403 ══')
{
  const r = await callDetail('practice', draftId, teacherA.token)
  want(r.status === 403, 'lượt bỏ dở (chưa submitted_at) → 403', `status ${r.status}`)
}

// ── 4. Lượt/id không tồn tại → 403 gộp (KHÔNG phải 404) ─────────────────────
console.log('\n══ attemptId không tồn tại → 403 gộp (không phải 404) ══')
{
  const r = await callDetail('practice', crypto.randomUUID(), teacherA.token)
  want(r.status === 403, 'attemptId ngẫu nhiên không tồn tại → 403, không phải 404', `status ${r.status}`)
}

// ── 5. Không có JWT / kind sai / attemptId sai dạng ──────────────────────────
console.log('\n══ 401 / 400 ══')
{
  const rNoAuth = await callDetail('practice', submittedId)
  want(rNoAuth.status === 401, 'không có Authorization → 401', `status ${rNoAuth.status}`)

  const rBadKind = await callDetail('bogus', submittedId, teacherA.token)
  want(rBadKind.status === 400, 'kind không hợp lệ → 400', `status ${rBadKind.status}`)

  const rBadId = await callDetail('practice', 'khong-phai-uuid', teacherA.token)
  want(rBadId.status === 400, 'attemptId không phải UUID → 400', `status ${rBadId.status}`)
}

// ── Dọn ──────────────────────────────────────────────────────────────────────
await admin.from('practice_answers').delete().eq('attempt_id', submittedId)
await admin.from('practice_attempts').delete().in('id', [submittedId, draftId])
await admin.from('dictation_attempts').delete().eq('id', dictationId)
await admin.from('students').delete().eq('id', studentId)
await cleanupExam(admin, exam.examId)
await admin.auth.admin.deleteUser(teacherA.id)
await admin.auth.admin.deleteUser(teacherB.id)

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('teacher-attempt-detail đúng (sở hữu HS + gộp 403 + payload đầy đủ)'))
