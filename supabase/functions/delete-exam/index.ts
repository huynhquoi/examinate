import { createClient } from 'npm:@supabase/supabase-js@2'
import { handlePreflight, json, UUID_RE } from '../_shared/http.ts'
import { ownsExam } from '../_shared/owns-exam.ts'
import { BUCKET } from '../_shared/signed-urls.ts'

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
  const [practiceAttempts, dictationAttempts, groups, questions] = await Promise.all([
    countFor('practice_attempts'),
    countFor('dictation_attempts'),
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

  const { data: files, error: listError } = await admin.storage.from(BUCKET).list(examId)
  if (listError) {
    console.error(`delete-exam: list media thất bại cho ${examId} — ${listError.message}`)
  } else if (files && files.length > 0) {
    const paths = files.map((f) => `${examId}/${f.name}`)
    const { error: removeError } = await admin.storage.from(BUCKET).remove(paths)
    if (removeError) {
      console.error(`delete-exam: xoá media thất bại cho ${examId} — ${removeError.message}`)
      return json(
        {
          error: 'storage_error',
          message: `Xoá media thất bại: ${removeError.message}. Chưa xoá gì trong DB.`,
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
