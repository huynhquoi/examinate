/**
 * `practice-exam` — trang đề: action `detail` (info đề, TỰ TẢI được qua `examId`
 * — bookmark `/practice/:examId`) + action `answers` (tab "Đáp án/transcript",
 * tải LƯỜI — chỉ gọi khi học sinh mở tab). Phase 02 Key Insight 2.
 *
 * KHÔNG nhét vào `practice-hub`: danh sách (hub, phân trang) và chi tiết MỘT đề
 * là hai việc khác nhau — hub giờ CHỈ trả trang hiện tại, nên bookmark thẳng vào
 * một đề không còn tìm được đề đó qua hub nữa. Hai action CÙNG MỘT function —
 * tiền lệ `practice-history` (`list`/`detail`).
 *
 * ════════════════════════════════════════════════════════════════════════════
 * `action=answers` CỐ Ý KHÔNG gọi `assertNoSecretsInPayload` (A3)
 * ════════════════════════════════════════════════════════════════════════════
 * Nhánh đó CHỨA ĐÚNG `correct_answer`/`explanation`/`transcript` — gọi lưới đó ở
 * đây sẽ NÉM NGAY cho MỌI request thành công. Gate của nó là `is_disabled =
 * false` (đề còn mở) — KHÔNG phải `review_unlocked_at`/`submitted_at`: đây là
 * bảng đáp án CHUNG của cả đề, không phải lượt luyện của MỘT học sinh (khác hẳn
 * `practice-history?action=detail`, xem `answers-action.ts`).
 *
 * `studentId` LUÔN từ `resolveIdentity(identityToken)` cho CẢ HAI action — không
 * dùng để lọc dữ liệu ở đây (đề/đáp án không thuộc về ai), nhưng vẫn BẮT BUỘC hợp
 * lệ để chặn người không có token thật đọc được đề, cùng nguyên tắc mọi Edge
 * Function học sinh khác.
 *
 * KHÔNG yêu cầu JWT: học sinh không có tài khoản.
 */
import { createClient } from 'npm:@supabase/supabase-js@2'
import { handlePreflight, json } from '../_shared/http.ts'
import { rejectIdentity, resolveIdentity } from '../_shared/practice-identity.ts'
import { handleAnswers } from './answers-action.ts'
import { handleDetail } from './detail-action.ts'

const ACTIONS = ['detail', 'answers'] as const
type Action = (typeof ACTIONS)[number]

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  let body: { identityToken?: unknown; action?: unknown; examId?: unknown }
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
    return json(
      { error: 'bad_request', message: `action không hợp lệ: ${String(body.action)}` },
      400,
    )
  }

  if (action === 'detail') return handleDetail(admin, body.examId)
  return handleAnswers(admin, body.examId)
})
