/**
 * `edit-exam` — xem và sửa đề đã nhập. Ba action.
 *
 * ════════════════════════════════════════════════════════════════════════════
 * `action=read` LÀ LỐI RA THỨ HAI CỦA `correct_answer` TRONG CẢ HỆ THỐNG
 * ════════════════════════════════════════════════════════════════════════════
 *
 * Lối thứ nhất là `practice-submit`/`practice-history?action=detail` (§8, tự do
 * cho học sinh đã định danh — A3). Lối này gác bằng QUYỀN SỞ HỮU ĐỀ, và chỉ
 * bằng nó — đây là lối DUY NHẤT cho GIÁO VIÊN.
 *
 * `verify_jwt = true` chặn được request không có token, nhưng nó KHÔNG nói token
 * thuộc về ai. Nên `ownsExam` chạy Ở ĐÂY, một lần, trước mọi action — không action
 * nào được phép tự lo phần đó, vì "tự lo" là thứ quên được.
 *
 * Mọi thay đổi ở file này phải được soi kỹ hơn code khác.
 *
 * ─── FUNCTION THỨ HAI YÊU CẦU JWT ──────────────────────────────────────────
 *
 * Các function của HỌC SINH đặt `verify_jwt = false` — định danh là token UUID
 * trong body (§4, học sinh không có tài khoản). Function này và `import-exam` là
 * của GIÁO VIÊN, nên giữ MẶC ĐỊNH `verify_jwt = true`: không có entry nào trong
 * `config.toml`. Đừng thêm vào.
 *
 * ─── BA ACTION ─────────────────────────────────────────────────────────────
 *
 *   read          → `read-exam-action.ts`     đề đầy đủ + signed URL xem media
 *   save-group    → `save-group-action.ts`    ghi một nhóm, all-or-nothing
 *   upload-media  → `upload-media-action.ts`  signed upload URL vào path MỚI
 *
 * Phase 01 đã gỡ action `regrade` cùng hàm chấm lại và bảng lượt thi của chế độ
 * thi thử (đã drop), và cổng "đề đang mở không sửa được" (`EDIT_PUBLISHED`) — sửa
 * được bất kỳ lúc nào, không còn khoá, không còn gì để chấm lại.
 */
import { createClient } from 'npm:@supabase/supabase-js@2'
import { handlePreflight, json, UUID_RE } from '../_shared/http.ts'
import { ownsExam } from '../_shared/owns-exam.ts'
import { handleRead } from './read-exam-action.ts'
import { handleSaveGroup } from './save-group-action.ts'
import { handleUploadMedia } from './upload-media-action.ts'

const ACTIONS = ['read', 'save-group', 'upload-media'] as const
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
  return handleSaveGroup(req, admin, teacherId, examId)
})
