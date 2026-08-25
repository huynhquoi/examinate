/**
 * `practice-history` — lịch sử luyện tập của MỘT học sinh, gác bằng `identityToken`.
 *
 * Function MỚI, KHÔNG thêm action vào `practice-hub` — ba lý do (phase 02, Key
 * Insights):
 *
 *   1. `practice-hub` là đường NÓNG NHẤT của khu học sinh (gọi mỗi lần mount shell,
 *      chỉ để lấy tên hiển thị) — nhồi lịch sử + payload xem lại vào đó là làm
 *      nặng đúng chỗ không được nặng.
 *   2. Comment đầu `practice-hub/index.ts` đã tuyên bố dứt khoát nó không trả lịch
 *      sử chi tiết — sửa comment đó để trỏ sang đây, thay vì âm thầm phá vỡ nó.
 *   3. Action `detail` cần bộ máy hoàn toàn khác (`fetchExamForReview` +
 *      `filterToParts` + `signMediaPaths`, qua `buildPracticeReviewPayload`) — ghép
 *      vào `practice-hub` là một file làm hai việc không liên quan.
 *
 * Hai action:
 *   list    → `list-action.ts`    mọi lượt (kể cả bỏ dở), rows snake_case khớp
 *             `PracticeAttemptRow`
 *   detail  → `detail-action.ts`  payload xem lại MỘT lượt ĐÃ NỘP, hình dạng
 *             `PracticeResult` — dùng chung `buildPracticeReviewPayload` với
 *             `practice-submit`
 *
 * `studentId` LUÔN lấy từ `resolveIdentity(identityToken)`, KHÔNG BAO GIỜ từ body —
 * đó là điều kiện duy nhất chặn em A xem được lịch sử/bài của em B.
 *
 * KHÔNG yêu cầu JWT: học sinh không có tài khoản (CLAUDE.md §4).
 */
import { createClient } from 'npm:@supabase/supabase-js@2'
import { handlePreflight, json } from '../_shared/http.ts'
import { rejectIdentity, resolveIdentity } from '../_shared/practice-identity.ts'
import { handleDetail } from './detail-action.ts'
import { handleList } from './list-action.ts'

const ACTIONS = ['list', 'detail'] as const
type Action = (typeof ACTIONS)[number]

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  let body: {
    identityToken?: unknown
    action?: unknown
    examId?: unknown
    practiceAttemptId?: unknown
  }
  try {
    body = (await req.json()) ?? {}
  } catch {
    return json({ error: 'bad_request', message: 'Body phải là JSON.' }, 400)
  }

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  )

  const identity = await resolveIdentity(admin, body.identityToken)
  if (!identity.ok) return rejectIdentity()

  const action = body.action as Action
  if (!ACTIONS.includes(action)) {
    return json({ error: 'bad_request', message: `action không hợp lệ: ${String(body.action)}` }, 400)
  }

  if (action === 'list') return handleList(admin, identity.studentId, body.examId)
  return handleDetail(admin, identity.studentId, body.practiceAttemptId)
})
