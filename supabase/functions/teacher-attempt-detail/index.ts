/**
 * `teacher-attempt-detail` — GV xem chi tiết MỘT lượt (luyện tập hoặc luyện nghe
 * điền từ) của học sinh mình sở hữu. Lối ra `correct_answer`/`explanation` THỨ HAI
 * phía GV (sau `edit-exam?action=read`) — gate là quyền sở hữu HỌC SINH
 * (`students.created_by = auth.uid()`), KHÔNG phải quyền sở hữu đề. CLAUDE.md §8
 * mục 3, phase-05.md Key Insight 2.
 *
 * `verify_jwt` mặc định true (không có khối riêng trong config.toml — xem comment
 * ở đó) — điều đó chỉ nói "có người đăng nhập". Sở hữu HỌC SINH mới là gate thật,
 * kiểm TRƯỚC khi đọc bất cứ nội dung nào (bài học `edit-exam?action=read`: JWT hợp
 * lệ không có nghĩa là ĐÚNG GV).
 *
 * `studentId` LUÔN suy từ chính hàng lượt (`practice_attempts`/`dictation_attempts`
 * theo `kind`), KHÔNG BAO GIỜ tin body — cùng nguyên tắc CLAUDE.md §2 NEVER #7, áp
 * cho phía GV: đọc hàng thật rồi mới hỏi "hàng này có phải của học sinh tôi sở hữu
 * không", không suy diễn ngược từ tham số client gửi.
 *
 * Payload trả về Y HỆT payload học sinh nhận (`buildPracticeReviewPayload`/
 * `buildDictationReviewPayload`) — tái dùng nguyên cấu trúc kiểm `submitted_at` +
 * lọc scope, không mở lối lộ mới. Ba lý do từ chối (không tồn tại / không sở hữu /
 * chưa nộp) GỘP LÀM MỘT 403, cùng khuôn `rejectIdentity()` phía học sinh — phân
 * biệt được là cho người dò biết họ đang dò đúng hướng.
 */
import { createClient } from 'npm:@supabase/supabase-js@2'
import { buildDictationReviewPayload, type DictationAttemptRow } from '../_shared/dictation-review-payload.ts'
import { handlePreflight, json, UUID_RE } from '../_shared/http.ts'
import { buildPracticeReviewPayload, PracticeReviewDenied } from '../_shared/practice-review-payload.ts'
import { signMediaPaths } from '../_shared/signed-urls.ts'

const KINDS = ['practice', 'dictation'] as const
type Kind = (typeof KINDS)[number]

const DENIED = () =>
  json(
    { error: 'forbidden', message: 'Lượt này không tồn tại hoặc không thuộc học sinh của bạn.' },
    403,
  )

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

  let body: { kind?: unknown; attemptId?: unknown }
  try {
    body = (await req.json()) ?? {}
  } catch {
    return json({ error: 'bad_request', message: 'Body phải là JSON.' }, 400)
  }

  const kind = body.kind as Kind
  const attemptId = body.attemptId
  if (!KINDS.includes(kind) || typeof attemptId !== 'string' || !UUID_RE.test(attemptId)) {
    return json({ error: 'bad_request', message: 'Thiếu kind hoặc attemptId hợp lệ.' }, 400)
  }

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  )

  // ── Cổng: đọc studentId từ CHÍNH hàng lượt, rồi kiểm sở hữu HỌC SINH ─────────
  const table: 'practice_attempts' | 'dictation_attempts' =
    kind === 'practice' ? 'practice_attempts' : 'dictation_attempts'

  const { data: row, error: rowError } = await admin
    .from(table)
    .select('student_id')
    .eq('id', attemptId)
    .maybeSingle()
  if (rowError) {
    console.error(`teacher-attempt-detail: doc ${table} loi ${rowError.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }
  if (!row) return DENIED()

  const { data: student, error: studentError } = await admin
    .from('students')
    .select('id')
    .eq('id', row.student_id)
    .eq('created_by', teacherId)
    .maybeSingle()
  if (studentError) {
    console.error(`teacher-attempt-detail: doc students loi ${studentError.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }
  if (!student) return DENIED()

  // ── kind='practice': dùng ĐÚNG helper của học sinh ────────────────────────
  if (kind === 'practice') {
    try {
      const payload = await buildPracticeReviewPayload(admin, row.student_id, attemptId)
      return json(payload)
    } catch (err) {
      if (err instanceof PracticeReviewDenied) return DENIED()
      console.error(err instanceof Error ? err.message : String(err))
      return json({ error: 'server_error' }, 500)
    }
  }

  // ── kind='dictation': dựng payload TỪ SNAPSHOT, cùng khuôn
  // `dictation-history/detail-action.ts` (KHÔNG đọc lại `question_groups` hiện tại). ──
  //
  // Chuỗi cột PHẢI là MỘT literal, không nối bằng `+` — supabase-js suy kiểu hàng
  // trả về từ chính literal đó; nối chuỗi làm mất kiểu (rơi về `GenericStringError`,
  // `deno check` không qua). Ép kiểu tường minh qua `DictationAttemptRow` (cùng
  // khuôn `AttemptRow` của `practice-review-payload.ts`) để không phụ thuộc suy
  // luận đó nữa.
  const { data, error: dRowError } = await admin
    .from('dictation_attempts')
    .select(
      'id, student_id, exam_id, group_id, marked_text, answers, blanks_total, correct_count, duration_seconds, submitted_at',
    )
    .eq('id', attemptId)
    .maybeSingle()
  if (dRowError) {
    console.error(`teacher-attempt-detail: doc dictation_attempts loi ${dRowError.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }
  // `DictationAttemptRow` (hình dạng `buildDictationReviewPayload` cần) không mang
  // `exam_id`/`group_id` — file này cần thêm hai cột đó để tự tra `exams`/
  // `question_groups`, nên mở rộng type tại chỗ thay vì sửa type dùng chung.
  const dRow = data as (DictationAttemptRow & { exam_id: string; group_id: string }) | null
  // Đã kiểm sở hữu ở trên bằng chính bảng này — `!dRow` chỉ còn xảy ra nếu hàng bị
  // xoá giữa hai lần đọc (hiếm), gộp cùng 403 chứ không lộ khác biệt.
  if (!dRow) return DENIED()

  const [examRes, groupRes] = await Promise.all([
    admin.from('exams').select('title').eq('id', dRow.exam_id).maybeSingle(),
    admin.from('question_groups').select('audio_url').eq('id', dRow.group_id).maybeSingle(),
  ])
  if (examRes.error || groupRes.error) {
    console.error('teacher-attempt-detail: doc exams/question_groups loi')
    return json({ error: 'server_error' }, 500)
  }

  const audioUrl = groupRes.data?.audio_url ?? null
  const signed = audioUrl !== null ? await signMediaPaths(admin, [audioUrl]) : new Map<string, string>()

  return json({
    ...buildDictationReviewPayload(dRow),
    examTitle: examRes.data?.title ?? '',
    audioPath: audioUrl !== null ? (signed.get(audioUrl) ?? null) : null,
  })
})
