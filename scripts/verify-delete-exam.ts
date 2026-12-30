import { execFileSync } from 'node:child_process'
import { createClient } from '@supabase/supabase-js'
import { buildExam, cleanupExam, getTeacherId } from './lib/exam-fixtures.ts'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { openMediaStorage } from './lib/media-storage.ts'
import { signInAs } from './lib/role-fixtures.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

const env = readLocalSupabaseEnv()
const FN = `${env.apiUrl}/functions/v1/delete-exam`
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})
const storage = openMediaStorage('local')
const teacherId = await getTeacherId(admin)

async function signIn(email: string, password: string): Promise<string> {
  const client = createClient(env.apiUrl, env.anonKey, { auth: { persistSession: false } })
  const { data, error } = await client.auth.signInWithPassword({ email, password })
  if (error || !data.session) throw new Error(`đăng nhập ${email}: ${error?.message}`)
  return data.session.access_token
}

async function callDelete(examId: string, token?: string) {
  const res = await fetch(FN, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ examId }),
  })
  const text = await res.text()
  let json: Record<string, unknown> | null = null
  try {
    json = JSON.parse(text)
  } catch {
    // Non-JSON body: caller inspects status/text.
  }
  return { status: res.status, text, json }
}

const runDelete = (args: string[]) => {
  try {
    return {
      code: 0,
      out: execFileSync('npx', ['tsx', 'scripts/delete-exam.ts', ...args], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      }),
      err: '',
    }
  } catch (err) {
    const e = err as { status?: number; stdout?: string; stderr?: string }
    return { code: e.status ?? -1, out: e.stdout ?? '', err: e.stderr ?? '' }
  }
}

const putCanary = (objectPath: string): Promise<void> =>
  storage.putObject(objectPath, new TextEncoder().encode('x'), 'audio/mpeg')
const listExam = (examId: string): Promise<string[]> => storage.listKeys(`${examId}/`)

const rowCount = async (table: string, examId: string): Promise<number> => {
  const column = table === 'exams' ? 'id' : 'exam_id'
  const { count, error } = await admin
    .from(table).select('*', { count: 'exact', head: true }).eq(column, examId)
  if (error) throw new Error(`đếm ${table} thất bại: ${error.message}`)
  return count ?? 0
}

async function mkPracticeAttempt(examId: string): Promise<{ attemptId: string; studentId: string }> {
  const { data: student, error: studentError } = await admin
    .from('students')
    .insert({ full_name: 'HS fixture verify-delete-exam', created_by: teacherId })
    .select('id')
    .single()
  if (studentError || !student) throw new Error(`tạo học sinh thất bại: ${studentError?.message}`)

  const { data: attempt, error: attemptError } = await admin
    .from('practice_attempts')
    .insert({ exam_id: examId, student_id: student.id, scope: 'full' })
    .select('id')
    .single()
  if (attemptError || !attempt) throw new Error(`tạo practice_attempt thất bại: ${attemptError?.message}`)

  return { attemptId: attempt.id as string, studentId: student.id as string }
}

async function mkDictationAttempt(
  examId: string,
): Promise<{ attemptId: string; studentId: string; groupId: string }> {
  const { data: student, error: studentError } = await admin
    .from('students')
    .insert({ full_name: 'HS fixture verify-delete-exam dictation', created_by: teacherId })
    .select('id')
    .single()
  if (studentError || !student) throw new Error(`tạo học sinh thất bại: ${studentError?.message}`)

  const { data: group, error: groupError } = await admin
    .from('question_groups')
    .insert({ exam_id: examId, part: 2, order_index: 999, transcript: 'Hello there friend' })
    .select('id')
    .single()
  if (groupError || !group) throw new Error(`tạo group thất bại: ${groupError?.message}`)

  const { data: attempt, error: attemptError } = await admin
    .from('dictation_attempts')
    .insert({
      student_id: student.id,
      exam_id: examId,
      group_id: group.id,
      blank_source: 'auto',
      marked_text: 'Hello [there] friend',
      answers: ['there'],
      blanks_total: 1,
      correct_count: 1,
      duration_seconds: 10,
    })
    .select('id')
    .single()
  if (attemptError || !attempt) throw new Error(`tạo dictation_attempt thất bại: ${attemptError?.message}`)

  return { attemptId: attempt.id as string, studentId: student.id as string, groupId: group.id as string }
}

console.log('\n══ CLI: đề có lượt luyện tập ══')
{
  const exam = await buildExam(admin, teacherId, '[DELETE] De co luot luyen tap', 2)
  const { attemptId, studentId } = await mkPracticeAttempt(exam.examId)

  const objectPath = `${exam.examId}/canary.mp3`
  await putCanary(objectPath)

  const r = runDelete([exam.examId, '--yes'])
  want(r.code !== 0, 'thoát khác 0', String(r.code))
  want(/KHÔNG xoá được/.test(r.err), 'nói rõ vì sao không xoá được',
    r.err.split('\n').find((l) => /KHÔNG xoá được/.test(l))?.trim() ?? '')
  want(/is_disabled/.test(r.err), 'gợi ý đường đúng (ẩn đề thay vì xoá)')

  want((await rowCount('exams', exam.examId)) === 1, 'hàng exams còn nguyên')
  want((await rowCount('questions', exam.examId)) === 3, 'câu hỏi còn nguyên',
    String(await rowCount('questions', exam.examId)))
  const files = await listExam(exam.examId)
  want(files.length === 1, 'media KHÔNG bị xoá (script dừng trước cả bước media)', String(files.length))

  await storage.deleteObjects([objectPath])
  await admin.from('practice_attempts').delete().eq('id', attemptId)
  await admin.from('students').delete().eq('id', studentId)
  await admin.from('exams').delete().eq('id', exam.examId)
}

console.log('\n══ CLI: đề chưa ai luyện tập ══')
{
  const exam = await buildExam(admin, teacherId, '[DELETE] De sach', 2)
  await putCanary(`${exam.examId}/canary.mp3`)

  want((await rowCount('questions', exam.examId)) === 3, 'ĐỐI CHỨNG: 3 câu trước khi xoá',
    String(await rowCount('questions', exam.examId)))
  want((await listExam(exam.examId)).length === 1, 'ĐỐI CHỨNG: 1 file media trước khi xoá')

  const r = runDelete([exam.examId, '--yes'])
  want(r.code === 0, 'thoát 0', `${r.code} — ${r.err.slice(0, 120)}`)
  want(/✓ xoá 1\/1 file/.test(r.out), 'báo xoá media', r.out.split('\n').find((l) => /xoá \d/.test(l))?.trim() ?? '')
  want(/✓ đã xoá đề/.test(r.out), 'báo xoá DB')

  want((await rowCount('exams', exam.examId)) === 0, 'hàng exams đã mất')
  want((await rowCount('question_groups', exam.examId)) === 0, 'group đi theo cascade')
  want((await rowCount('questions', exam.examId)) === 0, 'câu hỏi đi theo cascade')
  const filesAfter = await listExam(exam.examId)
  want(filesAfter.length === 0, 'bucket sạch (kiểm bằng list, không tin lời báo)', String(filesAfter.length))
}

console.log('\n══ CLI: đầu vào sai ══')
{
  const ghost = crypto.randomUUID()
  const r = runDelete([ghost, '--yes'])
  want(r.code !== 0, 'id không tồn tại → thoát khác 0', String(r.code))
  want(/Không có đề nào/.test(r.err), 'nói rõ không tìm thấy')

  const noArgs = runDelete([])
  want(noArgs.code !== 0, 'không có tham số → thoát khác 0', String(noArgs.code))
  want(/Dùng:/.test(noArgs.err), 'in cách dùng')
}

console.log('\n══ Edge Function delete-exam: 200 / 409 ══')
{
  const token = await signIn('gv@examinate.local', 'examinate-dev')

  const cleanExam = await buildExam(admin, teacherId, '[DELETE-FN] De sach', 2)
  await putCanary(`${cleanExam.examId}/canary (1) 'a'.mp3`)
  want((await listExam(cleanExam.examId)).length === 1, 'ĐỐI CHỨNG: 1 file media (tên có dấu cách, ngoặc, nháy)')
  const rOk = await callDelete(cleanExam.examId, token)
  want(rOk.status === 200, 'đề không lượt luyện tập → 200', `status ${rOk.status}`)
  want(rOk.json?.ok === true, 'body { ok: true }', JSON.stringify(rOk.json))
  want(rOk.json?.mediaLeft === 0, 'mediaLeft = 0: không còn file nào sót', JSON.stringify(rOk.json))
  want((await rowCount('exams', cleanExam.examId)) === 0, 'đề đã bị xoá thật')
  want((await listExam(cleanExam.examId)).length === 0, 'function xoá luôn media trên S3 (kiểm bằng list)')

  const blockedExam = await buildExam(admin, teacherId, '[DELETE-FN] De co luot', 2)
  const { attemptId, studentId } = await mkPracticeAttempt(blockedExam.examId)
  const rBlocked = await callDelete(blockedExam.examId, token)
  want(rBlocked.status === 409, 'đề có practice_attempts → 409', `status ${rBlocked.status}`)
  want(
    rBlocked.json?.error === 'has_practice_attempts',
    'error = has_practice_attempts',
    String(rBlocked.json?.error),
  )
  want((await rowCount('exams', blockedExam.examId)) === 1, 'đề bị chặn VẪN còn nguyên')

  await admin.from('practice_attempts').delete().eq('id', attemptId)
  await admin.from('students').delete().eq('id', studentId)
  await cleanupExam(admin, blockedExam.examId)
}

console.log('\n══ Edge Function delete-exam: 409 has_dictation_attempts ══')
{
  const token = await signIn('gv@examinate.local', 'examinate-dev')

  const dictationBlockedExam = await buildExam(admin, teacherId, '[DELETE-FN] De co luot dictation', 2)
  const dictationFixture = await mkDictationAttempt(dictationBlockedExam.examId)

  const rBlocked = await callDelete(dictationBlockedExam.examId, token)
  want(rBlocked.status === 409, 'đề có dictation_attempts → 409', `status ${rBlocked.status}`)
  want(
    rBlocked.json?.error === 'has_dictation_attempts',
    'error = has_dictation_attempts',
    String(rBlocked.json?.error),
  )
  want((await rowCount('exams', dictationBlockedExam.examId)) === 1, 'đề bị chặn (dictation) VẪN còn nguyên')

  await admin.from('dictation_attempts').delete().eq('id', dictationFixture.attemptId)
  await admin.from('students').delete().eq('id', dictationFixture.studentId)
  await cleanupExam(admin, dictationBlockedExam.examId)
}

console.log('\n══ Edge Function delete-exam: 409 has_study_sessions ══')
{
  const token = await signIn('gv@examinate.local', 'examinate-dev')

  const studyBlockedExam = await buildExam(admin, teacherId, '[DELETE-FN] De co phien luyen tap', 2)
  const { data: student, error: studentError } = await admin
    .from('students')
    .insert({ full_name: 'HS fixture verify-delete-exam study', created_by: teacherId })
    .select('id')
    .single()
  if (studentError || !student) throw new Error(`tạo học sinh thất bại: ${studentError?.message}`)
  const { data: session, error: sessionError } = await admin
    .from('study_sessions')
    .insert({ student_id: student.id, exam_id: studyBlockedExam.examId, parts: [5], total_count: 2, done_count: 0, correct_count: 0 })
    .select('id')
    .single()
  if (sessionError || !session) throw new Error(`tạo study_session thất bại: ${sessionError?.message}`)

  const rBlocked = await callDelete(studyBlockedExam.examId, token)
  want(rBlocked.status === 409, 'đề có study_sessions → 409', `status ${rBlocked.status}`)
  want(rBlocked.json?.error === 'has_study_sessions', 'error = has_study_sessions', String(rBlocked.json?.error))
  want((await rowCount('exams', studyBlockedExam.examId)) === 1, 'đề bị chặn (study) VẪN còn nguyên')

  await admin.from('study_sessions').delete().eq('id', session.id)
  await admin.from('students').delete().eq('id', student.id)
  await cleanupExam(admin, studyBlockedExam.examId)
}

console.log('\n══ đề đang được giao: 409 has_assignments, CLI cũng từ chối ══')
{
  const boss = await signInAs(env, { email: 'gv@examinate.local', password: 'examinate-dev' })
  const assignedExam = await buildExam(admin, teacherId, '[DELETE-FN] De dang duoc giao', 2)
  const media = `${assignedExam.examId}/canary.mp3`
  await putCanary(media)
  const className = `[DELETE-FN] Lop ${crypto.randomUUID().slice(0, 8)}`
  const { data: klass, error: classError } = await admin
    .from('classes').insert({ name: className, teacher_id: teacherId }).select('id').single()
  if (classError || !klass) throw new Error(`tạo lớp thất bại: ${classError?.message}`)
  const { data: assignmentId, error: assignError } = await boss.client.rpc('assignment_create', {
    p_class_id: klass.id, p_kind: 'exam', p_target_id: assignedExam.examId, p_parts: null, p_new_words: null,
    p_due_at: new Date(Date.now() + 3_600_000).toISOString(),
  })
  if (assignError) throw new Error(`giao bài thất bại: ${assignError.message}`)

  const rBlocked = await callDelete(assignedExam.examId, boss.token)
  want(rBlocked.status === 409 && rBlocked.json?.error === 'has_assignments', 'đề đang được giao → 409 has_assignments', rBlocked.text.slice(0, 80))
  want(String(rBlocked.json?.message).includes(className), 'câu báo nêu tên lớp')
  const cli = runDelete([assignedExam.examId, '--yes'])
  want(cli.code === 1 && cli.err.includes('bài giao'), 'CLI từ chối', `exit ${cli.code}`)
  want((await rowCount('exams', assignedExam.examId)) === 1, 'đề bị chặn VẪN còn nguyên')
  want((await listExam(assignedExam.examId)).includes(media), 'media VẪN còn nguyên')

  await boss.client.rpc('assignment_delete', { p_assignment_id: assignmentId })
  const rDone = await callDelete(assignedExam.examId, boss.token)
  want(rDone.status === 200, 'xoá bài giao rồi thì xoá được đề', String(rDone.status))
  await admin.from('classes').delete().eq('id', klass.id)
}

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('delete-exam đúng (CLI + Edge Function)'))
