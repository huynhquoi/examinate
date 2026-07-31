/**
 * `delete-exam.ts` — dọn được đề, và TỪ CHỐI dọn đề có lượt thi (finding M21).
 *
 * Vì sao cần test: đường xoá là đường duy nhất trong dự án chủ động phá dữ liệu.
 * Sai theo hướng "xoá quá nhiều" là mất điểm học sinh, không hoàn tác được; sai
 * theo hướng "xoá thiếu" là để lại media rác trong bucket private mà không còn gì
 * trỏ tới nó.
 *
 * Chạy: npm run verify:delete-exam
 */
import { execFileSync } from 'node:child_process'
import { createClient } from '@supabase/supabase-js'
import { buildAttempt, buildExam, getTeacherId } from './lib/exam-fixtures.ts'
import { BUCKET } from './lib/exam-import/upload-media.ts'
import { readLocalSupabaseEnv } from './lib/local-supabase-env.ts'
import { harnessCountsFailures, makeHarness } from './lib/verify-harness.ts'

const h = makeHarness()
const want = h.want

const env = readLocalSupabaseEnv()
const admin = createClient(env.apiUrl, env.serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})
const teacherId = await getTeacherId(admin)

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

// ── 1. Đề có LƯỢT THI → phải từ chối, và không được xoá gì ──────────────────
console.log('\n══ đề có lượt thi ══')
{
  const exam = await buildExam(admin, teacherId, '[DELETE] De co luot thi', 2)
  const attempt = await buildAttempt(admin, teacherId, exam.examId)

  // Một file media giả để kiểm rằng nó KHÔNG bị xoá khi script từ chối.
  const objectPath = `${exam.examId}/canary.mp3`
  await putCanary(objectPath)

  const r = runDelete([exam.examId, '--yes'])
  want(r.code !== 0, 'thoát khác 0', String(r.code))
  want(/KHÔNG xoá được/.test(r.err), 'nói rõ vì sao không xoá được',
    r.err.split('\n').find((l) => /KHÔNG xoá được/.test(l))?.trim() ?? '')
  want(/is_published = false/.test(r.err), 'gợi ý đường đúng (rút đề thay vì xoá)')

  want((await rowCount('exams', exam.examId)) === 1, 'hàng exams còn nguyên')
  want((await rowCount('questions', exam.examId)) === 3, 'câu hỏi còn nguyên',
    String(await rowCount('questions', exam.examId)))
  const { data: files } = await admin.storage.from(BUCKET).list(exam.examId)
  want((files ?? []).length === 1, 'media KHÔNG bị xoá (script dừng trước cả bước media)',
    String((files ?? []).length))

  // Dọn tay: attempt trước, rồi đề — đúng thứ tự mà FK `restrict` bắt buộc.
  await admin.storage.from(BUCKET).remove([objectPath])
  await admin.from('exam_attempts').update({ status: 'expired' }).eq('id', attempt.attemptId)
  await admin.from('exam_attempts').delete().eq('id', attempt.attemptId)
  await admin.from('students').delete().eq('id', attempt.studentId)
  await admin.from('exams').delete().eq('id', exam.examId)
}

// ── 2. Đề KHÔNG có lượt thi → xoá sạch cả media lẫn DB ──────────────────────
console.log('\n══ đề chưa ai thi ══')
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

// ── 3. Đầu vào sai ──────────────────────────────────────────────────────────
console.log('\n══ đầu vào sai ══')
{
  const ghost = crypto.randomUUID()
  const r = runDelete([ghost, '--yes'])
  want(r.code !== 0, 'id không tồn tại → thoát khác 0', String(r.code))
  want(/Không có đề nào/.test(r.err), 'nói rõ không tìm thấy')

  const noArgs = runDelete([])
  want(noArgs.code !== 0, 'không có tham số → thoát khác 0', String(noArgs.code))
  want(/Dùng:/.test(noArgs.err), 'in cách dùng')
}

console.log('\n══ harness tự kiểm ══')
want(harnessCountsFailures(), 'harness ĐẾM được kỳ vọng sai')

process.exit(h.summary('delete-exam đúng'))
