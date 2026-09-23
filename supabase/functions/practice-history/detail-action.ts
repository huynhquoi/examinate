/**
 * `action=detail` — payload xem lại của MỘT lượt luyện tập, hình dạng
 * `PracticeResult` (giống hệt cái `practice-submit` trả ngay sau khi nộp).
 *
 * KHÔNG tự kiểm chủ sở hữu/`submitted_at` — `buildPracticeReviewPayload` đã tự làm
 * cả hai việc đó, an toàn theo CẤU TRÚC (xem
 * `_shared/practice-review-payload.ts`). File này chỉ validate DẠNG
 * `practiceAttemptId` rồi gọi thẳng helper.
 *
 * ════════════════════════════════════════════════════════════════════════════
 * QUYẾT ĐỊNH ĐÃ CHỐT: KHÔNG kiểm `is_disabled` ở đây
 * ════════════════════════════════════════════════════════════════════════════
 *
 * Bật `is_disabled` chỉ ẩn đề khỏi `practice-hub`/`/dictation` (không luyện MỚI
 * được nữa) — KHÔNG xoá quyền xem lại lịch sử/chi tiết các lượt ĐÃ NỘP trước đó.
 * Học sinh giữ nguyên quyền xem điểm + đáp án + giải thích của mọi lượt mình đã
 * hoàn thành, vĩnh viễn, bất kể GV sau đó có bật cờ hay xoá đề khỏi danh sách
 * luyện tập hiện hành. Đây là quyết định SẢN PHẨM đã chốt (phase 02, Security
 * Considerations), không phải một gate bị quên.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json, UUID_RE } from '../_shared/http.ts'
import { rejectIdentity } from '../_shared/practice-identity.ts'
import {
  buildPracticeReviewPayload,
  PracticeReviewDenied,
} from '../_shared/practice-review-payload.ts'

export async function handleDetail(
  admin: SupabaseClient,
  studentId: string,
  practiceAttemptId: unknown,
): Promise<Response> {
  // Cùng khuôn `practice-submit` (dòng 89-91): sai dạng cũng đi thẳng vào 403 gộp,
  // không phải 400 — phân biệt được là cho người dò biết họ đang dò đúng hướng.
  if (typeof practiceAttemptId !== 'string' || !UUID_RE.test(practiceAttemptId)) {
    return rejectIdentity()
  }

  try {
    const payload = await buildPracticeReviewPayload(admin, studentId, practiceAttemptId)
    return json(payload)
  } catch (err) {
    if (err instanceof PracticeReviewDenied) return rejectIdentity()
    console.error(err instanceof Error ? err.message : String(err))
    return json({ error: 'server_error' }, 500)
  }
}
