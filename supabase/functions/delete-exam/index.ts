import { handlePreflight, json, UUID_RE } from '../_shared/http.ts'
import { rejectIfAssigned } from '../_shared/assigned-classes.ts'
import { ownsExam } from '../_shared/owns-exam.ts'
import { deleteObjects, listKeys } from '../_shared/media-storage.ts'
import { requireRole } from '../_shared/require-role.ts'

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  const gate = await requireRole(req, ['admin'])
  if (!gate.ok) return gate.response
  const { admin, userId: teacherId } = gate

  let raw: unknown
  try {
    raw = await req.json()
  } catch {
    return json({ error: 'bad_request', message: 'Body phải là JSON.' }, 400)
  }
  const examId = String((raw as { examId?: unknown })?.examId ?? '')
  if (!UUID_RE.test(examId)) {
    return json({ error: 'bad_request', message: 'Thiếu examId.' }, 400)
  }

  // Ownership gate before any destructive step.
  if (!(await ownsExam(admin, examId, teacherId))) {
    return json(
      { error: 'forbidden', message: 'Đề không tồn tại hoặc không thuộc tài khoản này.' },
      403,
    )
  }

  const countFor = async (table: string): Promise<number> => {
    const { count, error } = await admin
      .from(table)
      .select('*', { count: 'exact', head: true })
      .eq('exam_id', examId)
    if (error || count === null) throw new Error(`${table}: ${error?.message ?? 'không có số đếm'}`)
    return count
  }
  let counts: number[]
  try {
    counts = await Promise.all(
      ['practice_attempts', 'dictation_attempts', 'study_sessions', 'question_groups', 'questions'].map(countFor),
    )
  } catch (e) {
    // Fail closed: a failed count must not read as "no attempts".
    console.error(`delete-exam: đếm dữ liệu thất bại cho ${examId} — ${e instanceof Error ? e.message : e}`)
    return json({ error: 'db_error', message: 'Không kiểm tra được đề có lượt làm hay không. Chưa xoá gì, thử lại sau.' }, 500)
  }
  const [practiceAttempts, dictationAttempts, studySessions, groups, questions] = counts

  // Exams with attempts cannot be deleted (FK restrict); teachers hide them with is_disabled instead.
  if (practiceAttempts > 0) {
    return json(
      {
        error: 'has_practice_attempts',
        message:
          `Đề này có ${practiceAttempts} lượt luyện tập nên không xoá được. ` +
          'Muốn ẩn đề khỏi học viên: bật "Ẩn đề" (is_disabled) ở trang sửa đề.',
      },
      409,
    )
  }
  if (dictationAttempts > 0) {
    return json(
      {
        error: 'has_dictation_attempts',
        message:
          `Đề này có ${dictationAttempts} lượt luyện nghe điền từ nên không xoá được. ` +
          'Muốn ẩn đề khỏi học viên: bật "Ẩn đề" (is_disabled) ở trang sửa đề.',
      },
      409,
    )
  }

  if (studySessions > 0) {
    return json(
      {
        error: 'has_study_sessions',
        message:
          `Đề này có ${studySessions} phiên Luyện tập nên không xoá được. ` +
          'Muốn ẩn đề khỏi học viên: bật "Ẩn đề" (is_disabled) ở trang sửa đề.',
      },
      409,
    )
  }

  const assigned = await rejectIfAssigned(admin, 'exam_id', examId)
  if (assigned) return assigned

  let paths: string[]
  try {
    paths = await listKeys(`${examId}/`)
  } catch (e) {
    // Fail closed: without the list, this exam's media could never be cleaned up.
    console.error(`delete-exam: list media thất bại cho ${examId} — ${e instanceof Error ? e.message : e}`)
    return json(
      { error: 'storage_error', message: 'Không liệt kê được media của đề. Chưa xoá gì.' },
      500,
    )
  }

  // DB first: a foreign key can still refuse the delete, and media must survive that.
  const { error: deleteError } = await admin.from('exams').delete().eq('id', examId)
  if (deleteError) {
    console.error(`delete-exam: xoá DB thất bại cho ${examId} — ${deleteError.message}`)
    return json(
      { error: 'db_error', message: `Xoá đề thất bại: ${deleteError.message}. Chưa xoá gì, media còn nguyên.` },
      500,
    )
  }

  const mediaLeft = await removeMedia(examId, paths)
  return json({ ok: true, deletedGroups: groups, deletedQuestions: questions, mediaLeft })
})

async function removeMedia(examId: string, paths: string[]): Promise<number> {
  if (paths.length === 0) return 0
  try {
    const { errors } = await deleteObjects(paths)
    if (errors.length > 0) console.error(`delete-exam: đề ${examId} đã xoá, còn sót media — ${errors.join(', ')}`)
    return errors.length
  } catch (e) {
    console.error(
      `delete-exam: đề ${examId} đã xoá, chưa xoá được media (${e instanceof Error ? e.message : e}) — ${paths.join(', ')}`,
    )
    return paths.length
  }
}
