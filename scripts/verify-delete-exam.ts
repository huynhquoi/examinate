/**
 * `delete-exam.ts` (CLI) + Edge Function `delete-exam` — dọn được đề, và TỪ CHỐI
 * dọn đề có lượt luyện tập (finding M21, cập nhật phase 01).
 *
 * Vì sao cần test: đường xoá là đường duy nhất trong dự án chủ động phá dữ liệu.
 * Sai theo hướng "xoá quá nhiều" là mất lịch sử luyện tập của học sinh, không hoàn
 * tác được; sai theo hướng "xoá thiếu" là để lại media rác trong bucket private mà
 * không còn gì trỏ tới nó.
 *
 * Phase 01 đã gỡ `exam_attempts`/`exam_links` — rào chặn xoá giờ là
 * `practice_attempts` (`on delete restrict`, lịch sử luyện tập đi theo đề). CLI và
 * Edge Function dùng CHUNG lý lẽ đó (xem comment đầu hai file), nên suite này kiểm
 * cả hai: CLI qua exit code, Edge Function qua HTTP 200/409.
 *
 * Chạy: npm run verify:delete-exam
 */
import { execFileSync } from 'node:child_process'
import { createClient } from '@supabase/supabase-js'
import { buildExam, cleanupExam, getTeacherId } from './lib/exam-fixtures.ts'
import { BUCKET } from './lib/exam-import/upload-media.ts'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

const env = readLocalSupabaseEnv()
const FN = `${env.apiUrl}/functions/v1/delete-exam`
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})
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
    /* caller kiểm status */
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

/** File media giả. `Buffer`, không `Blob`: storage client cần bytes thật. */
const putCanary = async (objectPath: string): Promise<void> => {
  const { error } = await admin.storage.from(BUCKET).upload(objectPath, Buffer.from('x'), {
    contentType: 'audio/mpeg', upsert: true,
  })
  if (error) throw new Error(`không upload được canary: ${error.message}`)
}

/** Bảng `exams` khoá bằng `id`, các bảng con bằng `exam_id`. */
const rowCount = async (table: string, examId: string): Promise<number> => {
  const column = table === 'exams' ? 'id' : 'exam_id'
  const { count, error } = await admin
    .from(table).select('*', { count: 'exact', head: true }).eq(column, examId)
  if (error) throw new Error(`đếm ${table} thất bại: ${error.message}`)
  return count ?? 0
}

/** Một lượt luyện tập tối thiểu (scope=full) — đủ để kích `on delete restrict`. */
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

/** Cùng vai trò `mkPracticeAttempt` nhưng cho `dictation_attempts` (phase 04) —
 *  dựng thẳng bằng service_role, không đi qua `dictation-submit` (không cần
 *  đúng thuật toán đục lỗ thật, chỉ cần một hàng tồn tại để kích FK restrict). */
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

// ── 1. CLI: đề có LƯỢT LUYỆN TẬP → phải từ chối, không được xoá gì ──────────
console.log('\n══ CLI: đề có lượt luyện tập ══')
{
  const exam = await buildExam(admin, teacherId, '[DELETE] De co luot luyen tap', 2)
  const { attemptId, studentId } = await mkPracticeAttempt(exam.examId)

  // Một file media giả để kiểm rằng nó KHÔNG bị xoá khi script từ chối.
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
  const { data: files } = await admin.storage.from(BUCKET).list(exam.examId)
  want((files ?? []).length === 1, 'media KHÔNG bị xoá (script dừng trước cả bước media)',
    String((files ?? []).length))

  // Dọn tay: lượt luyện tập trước, rồi đề — đúng thứ tự mà FK `restrict` bắt buộc.
  await admin.storage.from(BUCKET).remove([objectPath])
  await admin.from('practice_attempts').delete().eq('id', attemptId)
  await admin.from('students').delete().eq('id', studentId)
  await admin.from('exams').delete().eq('id', exam.examId)
}

// ── 2. CLI: đề KHÔNG có lượt → xoá sạch cả media lẫn DB ─────────────────────
console.log('\n══ CLI: đề chưa ai luyện tập ══')
{
  const exam = await buildExam(admin, teacherId, '[DELETE] De sach', 2)
  await putCanary(`${exam.examId}/canary.mp3`)

  // ĐỐI CHỨNG: mọi thứ THẬT SỰ có mặt trước khi xoá. Không có câu này thì "đã sạch"
  // ở dưới đúng vì lý do sai.
  want((await rowCount('questions', exam.examId)) === 3, 'ĐỐI CHỨNG: 3 câu trước khi xoá',
    String(await rowCount('questions', exam.examId)))
  const { data: filesBefore } = await admin.storage.from(BUCKET).list(exam.examId)
  want((filesBefore ?? []).length === 1, 'ĐỐI CHỨNG: 1 file media trước khi xoá')

  const r = runDelete([exam.examId, '--yes'])
  want(r.code === 0, 'thoát 0', `${r.code} — ${r.err.slice(0, 120)}`)
  want(/✓ xoá 1\/1 file/.test(r.out), 'báo xoá media', r.out.split('\n').find((l) => /xoá \d/.test(l))?.trim() ?? '')
  want(/✓ đã xoá đề/.test(r.out), 'báo xoá DB')

  want((await rowCount('exams', exam.examId)) === 0, 'hàng exams đã mất')
  want((await rowCount('question_groups', exam.examId)) === 0, 'group đi theo cascade')
  want((await rowCount('questions', exam.examId)) === 0, 'câu hỏi đi theo cascade')
  const { data: filesAfter } = await admin.storage.from(BUCKET).list(exam.examId)
  want((filesAfter ?? []).length === 0, 'bucket sạch (kiểm bằng list, không tin lời báo)',
    String((filesAfter ?? []).length))
}

// ── 3. CLI: đầu vào sai ──────────────────────────────────────────────────────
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

// ── 4. Edge Function: đề không lượt → 200; đề có lượt → 409 ─────────────────
console.log('\n══ Edge Function delete-exam: 200 / 409 ══')
{
  const token = await signIn('gv@examinate.local', 'examinate-dev')

  const cleanExam = await buildExam(admin, teacherId, '[DELETE-FN] De sach', 2)
  const rOk = await callDelete(cleanExam.examId, token)
  want(rOk.status === 200, 'đề không lượt luyện tập → 200', `status ${rOk.status}`)
  want(rOk.json?.ok === true, 'body { ok: true }', JSON.stringify(rOk.json))
  want((await rowCount('exams', cleanExam.examId)) === 0, 'đề đã bị xoá thật')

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

// ── 5. Edge Function: đề có LƯỢT LUYỆN NGHE ĐIỀN TỪ → 409 (phase 04) ────────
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

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('delete-exam đúng (CLI + Edge Function)'))
