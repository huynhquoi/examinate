/**
 * `edit-exam` — xem và sửa đề đã nhập. Bốn action.
 *
 * ════════════════════════════════════════════════════════════════════════════
 * `action=read` LÀ LỐI RA THỨ HAI CỦA `correct_answer` TRONG CẢ HỆ THỐNG
 * ════════════════════════════════════════════════════════════════════════════
 *
 * Lối thứ nhất là `get-result` (token + `review_unlocked_at`). Lối này gác bằng
 * QUYỀN SỞ HỮU ĐỀ, và chỉ bằng nó.
 *
 * `verify_jwt = true` chặn được request không có token, nhưng nó KHÔNG nói token
 * thuộc về ai. Nên `ownsExam` chạy Ở ĐÂY, một lần, trước mọi action — không action
 * nào được phép tự lo phần đó, vì "tự lo" là thứ quên được.
 *
 * Mọi thay đổi ở file này phải được soi kỹ hơn code khác.
 *
 * ─── FUNCTION THỨ HAI YÊU CẦU JWT ──────────────────────────────────────────
 *
 * Sáu function của HỌC SINH đặt `verify_jwt = false` — định danh là token UUID
 * trong body (§4, học sinh không có tài khoản). Function này và `import-exam` là
 * của GIÁO VIÊN, nên giữ MẶC ĐỊNH `verify_jwt = true`: không có entry nào trong
 * `config.toml`. Đừng thêm vào.
 *
 * ─── BỐN ACTION ────────────────────────────────────────────────────────────
 *
 *   read          → `read-exam-action.ts`     đề đầy đủ + signed URL xem media
 *   save-group    → `save-group-action.ts`    ghi một nhóm, all-or-nothing
 *   upload-media  → `upload-media-action.ts`  signed upload URL vào path MỚI
 *   regrade       → ngay dưới đây (ngắn)      chấm lại — CHỈ khi GV bấm
 *
 * ─── CHẤM LẠI KHÔNG TỰ ĐỘNG ────────────────────────────────────────────────
 *
 * `save-group` trả `answers_changed` + `submitted_count`; trang GV dùng hai con số
 * đó để HỎI. Đổi điểm học sinh là việc phải nhìn thấy được, không phải hệ quả ngầm
 * của việc gõ vào một ô.
 */
import { createClient } from 'npm:@supabase/supabase-js@2'
import { handlePreflight, json, UUID_RE } from '../_shared/http.ts'
import { ownsExam } from '../_shared/owns-exam.ts'
import { handleRead } from './read-exam-action.ts'
import { handleSaveGroup } from './save-group-action.ts'
import { handleUploadMedia } from './upload-media-action.ts'

const ACTIONS = ['read', 'save-group', 'upload-media', 'regrade'] as const
type Action = (typeof ACTIONS)[number]

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  const action = (new URL(req.url).searchParams.get('action') ?? 'read') as Action
  if (!ACTIONS.includes(action)) {
    return json({ error: 'bad_request', message: `action không hợp lệ: ${action}` }, 400)
  }

  // ── GV là ai ──────────────────────────────────────────────────────────────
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

  // ── `examId` — mọi action đều cần, và mọi action đều phải kiểm sở hữu ─────
  //
  // Body đọc MỘT LẦN ở đây rồi truyền tiếp: `Request.json()` chỉ gọi được một lần,
  // và các action còn cần đọc phần còn lại của body.
  let raw: unknown
  try {
    raw = await req.clone().json()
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

  // KHÔNG phân biệt "đề không tồn tại" với "đề của người khác" — phân biệt là nói
  // cho người dò biết id nào có thật.
  if (!(await ownsExam(admin, examId, teacherId))) {
    return json(
      { error: 'forbidden', message: 'Đề không tồn tại hoặc không thuộc tài khoản này.' },
      403,
    )
  }

  if (action === 'read') return handleRead(admin, examId)
  if (action === 'upload-media') return handleUploadMedia(req, admin, examId)
  if (action === 'save-group') return handleSaveGroup(req, admin, teacherId, examId)

  // ── action=regrade ────────────────────────────────────────────────────────
  //
  // KHÔNG chặn bởi `is_published`: chấm lại không sửa đề, và GV cần chấm lại được
  // cả sau khi đã mở đề lại cho lớp sau.
  const { data, error } = await admin.rpc('regrade_exam_answers', {
    p_exam_id: examId,
    p_teacher_id: teacherId,
  })
  if (error) {
    console.error(`regrade_exam_answers thất bại: ${error.message}`)
    return json({ error: 'db_error', message: `Chấm lại thất bại: ${error.message}` }, 500)
  }

  const out = (data ?? {}) as { regraded?: number; changed?: number; skipped?: number }
  return json({
    ok: true,
    regraded: out.regraded ?? 0,
    changed: out.changed ?? 0,
    // > 0 nghĩa là bảng quy đổi thiếu dòng cho raw của những bài đó. Im lặng bỏ qua
    // là biến nhánh phòng thủ thành nhánh nói dối — trang GV phải nói ra.
    skipped: out.skipped ?? 0,
  })
})
