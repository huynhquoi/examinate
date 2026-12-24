import { createClient } from 'npm:@supabase/supabase-js@2'
import { handlePreflight, json, UUID_RE } from '../_shared/http.ts'
import { ownsExam } from '../_shared/owns-exam.ts'
import { deleteObjects, listKeys } from '../_shared/media-storage.ts'

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  const asTeacher = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_ANON_KEY') ?? '',
    {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
      auth: { persistSession: false },
    },
  )
  const { data: userData } = await asTeacher.auth.getUser()
  const teacherId = userData?.user?.id
  if (!teacherId) {
    return json({ error: 'unauthorized', message: 'Cần đăng nhập bằng tài khoản giáo viên.' }, 401)
  }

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

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  )

  // Ownership gate before any destructive step.
  if (!(await ownsExam(admin, examId, teacherId))) {
    return json(
      { error: 'forbidden', message: 'Đề không tồn tại hoặc không thuộc tài khoản này.' },
      403,
    )
  }

  const countFor = async (table: string): Promise<number> => {
    const { count } = await admin
      .from(table)
      .select('*', { count: 'exact', head: true })
      .eq('exam_id', examId)
    return count ?? 0
  }
  const [practiceAttempts, dictationAttempts, studySessions, groups, questions] = await Promise.all([
    countFor('practice_attempts'),
    countFor('dictation_attempts'),
    countFor('study_sessions'),
    countFor('question_groups'),
    countFor('questions'),
  ])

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

  let paths: string[]
  try {
    paths = await listKeys(`${examId}/`)
  } catch (e) {
    // Fail closed: deleting the DB rows anyway would orphan this exam's media for good.
    console.error(`delete-exam: list media thất bại cho ${examId} — ${e instanceof Error ? e.message : e}`)
    return json(
      { error: 'storage_error', message: 'Không liệt kê được media của đề. Chưa xoá gì trong DB.' },
      500,
    )
  }
  if (paths.length > 0) {
    const { errors } = await deleteObjects(paths)
    if (errors.length > 0) {
      console.error(`delete-exam: xoá media thất bại cho ${examId} — ${errors.join(', ')}`)
      return json(
        {
          error: 'storage_error',
          message: `Xoá media thất bại (${errors.length}/${paths.length} file, vd ${errors[0]}). Chưa xoá gì trong DB.`,
        },
        500,
      )
    }
  }

  const { error: deleteError } = await admin.from('exams').delete().eq('id', examId)
  if (deleteError) {
    return json(
      {
        error: 'db_error',
        message: `Xoá đề thất bại: ${deleteError.message}. Media đã xoá.`,
      },
      500,
    )
  }

  return json({ ok: true, deletedGroups: groups, deletedQuestions: questions })
})
