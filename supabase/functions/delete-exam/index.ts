/**
 * `delete-exam` — xoá hẳn một đề: media trong bucket + mọi hàng DB liên quan.
 *
 * Bản teacher-UI của `scripts/delete-exam.ts` (dùng service_role, chỉ chạy local).
 * Cùng thứ tự, cùng lý do — xem chú thích đầy đủ ở script đó. Tóm tắt:
 *
 *   1. `exam_attempts` / `practice_attempts` có hàng nào cho đề này → CHẶN, trả 409.
 *      Đây là `on delete restrict` có chủ đích (§4: mất điểm học sinh là không chấp
 *      nhận được) — kiểm trước để trả lỗi tiếng Việt, không để Postgres trả 23503.
 *   2. Media trước, DB sau: hàng `exams` mất thì không còn gì trỏ tới thư mục media.
 *      Bucket rỗng hoặc thư mục không tồn tại KHÔNG PHẢI lỗi — nghĩa là media đã bị
 *      xoá từ trước (hoặc đề chưa có media), cứ tiếp tục xoá đề, không trả not-found.
 *   3. `exam_links` xoá tường minh TRƯỚC `exams` — cũng `on delete restrict`, không
 *      cascade. An toàn vì bước 1 đã chặn đề còn attempt (nên link không còn ai giữ).
 *   4. Xoá `exams` — `question_groups` + `questions` cascade theo.
 *
 * `verify_jwt = true` (mặc định, không có entry trong config.toml) — function của
 * GIÁO VIÊN, giống `edit-exam`/`import-exam`. `ownsExam` chạy TRƯỚC MỌI THAO TÁC.
 */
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

  // KHÔNG phân biệt "đề không tồn tại" với "đề của người khác" (giống edit-exam).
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
  const [attempts, practiceAttempts, links, groups, questions] = await Promise.all([
    countFor('exam_attempts'),
    countFor('practice_attempts'),
    countFor('exam_links'),
    countFor('question_groups'),
    countFor('questions'),
  ])

  if (attempts > 0) {
    return json(
      {
        error: 'has_attempts',
        message:
          `Đề này có ${attempts} lượt thi nên không xoá được — điểm học sinh đi theo đề. ` +
          'Muốn ẩn đề: rút đề (is_published = false), token cũ thành vô dụng ngay.',
      },
      409,
    )
  }
  if (practiceAttempts > 0) {
    return json(
      {
        error: 'has_practice_attempts',
        message:
          `Đề này có ${practiceAttempts} lượt luyện tập nên không xoá được. ` +
          'Muốn ẩn đề: tắt practice_enabled hoặc is_published = false.',
      },
      409,
    )
  }

  // ── Media trước, DB sau ────────────────────────────────────────────────────
  //
  // Thư mục rỗng / không tồn tại = không có gì để xoá, KHÔNG PHẢI lỗi — tiếp tục.
  const { data: files, error: listError } = await admin.storage.from(BUCKET).list(examId)
  if (listError) {
    // Lỗi đọc bucket (khác "không có gì") — log để truy vết, nhưng không chặn xoá đề:
    // đề mồ côi không có media trỏ tới thì vô hại hơn đề không xoá được.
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

  // `exam_links` không cascade — xoá tường minh trước `exams`.
  if (links > 0) {
    const { error: linkError } = await admin.from('exam_links').delete().eq('exam_id', examId)
    if (linkError) {
      return json(
        {
          error: 'db_error',
          message: `Xoá link lớp thất bại: ${linkError.message}. Media đã xoá, DB chưa xoá.`,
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

  return json({ ok: true, deletedGroups: groups, deletedQuestions: questions, deletedLinks: links })
})
