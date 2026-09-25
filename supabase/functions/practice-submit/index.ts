/**
 * `practice-submit` — chấm một lượt luyện tập, TRẢ đáp án/giải thích/transcript
 * của ĐÚNG phạm vi đã luyện.
 *
 * ════════════════════════════════════════════════════════════════════════════
 * LỐI RA THỨ BA CỦA `correct_answer` (sau `get-result` và `edit-exam?action=read`)
 * ════════════════════════════════════════════════════════════════════════════
 *
 * Bốn điều kiện, thiếu một là hỏng:
 *
 *   1. identityToken hợp lệ                → bằng không: 403 chung chung
 *   2. lượt luyện thuộc CHÍNH em ấy         → bằng không: 403, CÙNG câu với token sai
 *   3. `submitted_at` đóng dấu TRONG lời gọi này → mới đọc `fetchExamForReview`
 *   4. lọc theo `scope` (`filterToParts`)   → KHÔNG trả đáp án ngoài phạm vi đã luyện
 *
 * Ba lý do từ chối ở bước 1–2 (token rác / lượt của em khác / lượt không tồn tại)
 * gộp làm MỘT — cùng 403, cùng message. Phân biệt được là cho người dò biết họ
 * đang dò đúng hướng.
 *
 * KHÔNG yêu cầu JWT: học sinh không có tài khoản.
 */
import { createClient } from 'npm:@supabase/supabase-js@2'
import { handlePreflight, json, UUID_RE } from '../_shared/http.ts'
import { practiceErrorResponse } from '../_shared/practice-errors.ts'
import { rejectIdentity, resolveIdentity } from '../_shared/practice-identity.ts'
import { buildPracticeReviewPayload, PracticeReviewDenied } from '../_shared/practice-review-payload.ts'

/** Một đề tối đa 200 câu — trần dư cho cả đề, chặn body phình vô hạn trước khi
 *  lặp/gửi RPC (cùng tinh thần `MAX_ANSWERS` của `dictation-submit`). */
const MAX_ANSWERS = 210

/**
 * `grade_practice_attempt` KHÔNG tự validate dạng `p_answers` (phase 01 review M1):
 * `jsonb_each_text` lỗi thô nếu không phải object, `j.key::uuid` lỗi cast thô nếu
 * key không phải UUID. Lỗi thô đó KHÔNG theo khuôn `TOKEN: mo ta` nên sẽ rơi xuống
 * nhánh 500 chung nếu không được lọc trước ở đây.
 *
 * Hai lớp tách bạch, cả hai đều là validate DẠNG dữ liệu (được phép ở Edge
 * Function), không phải validate NGHIỆP VỤ (bị cấm):
 *
 *   1. `answers` KHÔNG phải object (mảng, chuỗi, số, null) → 400 ngay, không gọi RPC.
 *      Đây là lỗi hình dạng ở tầng TRÊN CÙNG, khác hẳn key/value lẻ tẻ sai bên trong.
 *   2. Trong một object hợp lệ, TỪNG key không khớp `UUID_RE` bị BỎ QUA (không làm
 *      hỏng cả request) — một câu hỏi lạc không được phép huỷ toàn bộ bài nộp.
 */
function sanitizeAnswers(input: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(input)) {
    if (!UUID_RE.test(key)) continue
    out[key] = typeof value === 'string' ? value : String(value)
  }
  return out
}

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  let body: {
    identityToken?: unknown
    practiceAttemptId?: unknown
    answers?: unknown
    durationSeconds?: unknown
  }
  try {
    body = (await req.json()) ?? {}
  } catch {
    return json({ error: 'bad_request', message: 'Body phải là JSON.' }, 400)
  }

  const { identityToken, practiceAttemptId, answers, durationSeconds } = body

  // Lỗi hình dạng ở tầng TRÊN CÙNG của `answers` — chặn TRƯỚC khi tới RPC. Xem
  // comment đầy đủ ở `sanitizeAnswers`.
  if (typeof answers !== 'object' || answers === null || Array.isArray(answers)) {
    return json({ error: 'bad_request', message: 'answers phải là object { questionId: "A" }.' }, 400)
  }
  if (Object.keys(answers).length > MAX_ANSWERS) {
    return json({ error: 'bad_request', message: `answers tối đa ${MAX_ANSWERS} câu.` }, 400)
  }

  // `durationSeconds` (phase 03) TUỲ CHỌN — thiếu vẫn nộp được (RPC mặc định NULL →
  // kẹp về 0, xem migration `20260926090000`). CÓ mà sai dạng thì 400 ngay, không
  // để lọt xuống RPC thành lỗi cast thô: âm/thập phân vẫn là SỐ hợp lệ về mặt kiểu
  // (RPC tự kẹp giá trị, không phải việc validate ở đây) — chỉ chặn "không phải số".
  if (
    durationSeconds !== undefined &&
    durationSeconds !== null &&
    typeof durationSeconds !== 'number'
  ) {
    return json({ error: 'bad_request', message: 'durationSeconds phải là số.' }, 400)
  }
  const rpcDuration =
    typeof durationSeconds === 'number' && Number.isFinite(durationSeconds)
      ? Math.trunc(durationSeconds)
      : null

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  )

  // ── Điều kiện 1 ─────────────────────────────────────────────────────────────
  const identity = await resolveIdentity(admin, identityToken)
  if (!identity.ok) return rejectIdentity()

  if (typeof practiceAttemptId !== 'string' || !UUID_RE.test(practiceAttemptId)) {
    return rejectIdentity()
  }

  // ── Điều kiện 2: tồn tại + thuộc CHÍNH em này, gộp làm một ───────────────────
  const { data: attemptRow, error: attemptError } = await admin
    .from('practice_attempts')
    .select('exam_id, student_id, scope, parts')
    .eq('id', practiceAttemptId)
    .maybeSingle()

  if (attemptError) {
    console.error(`practice-submit: doc practice_attempts loi ${attemptError.code ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }
  if (!attemptRow || attemptRow.student_id !== identity.studentId) return rejectIdentity()

  // Chấm — đóng dấu `submitted_at` TRONG lời gọi này, hoặc trả lại số cũ nếu đã nộp.
  // Cast an toàn: guard phía trên đã xác nhận runtime là object, không null/mảng —
  // TS chỉ thu hẹp `unknown` về `object`, thiếu index signature `sanitizeAnswers` cần.
  const cleanAnswers = sanitizeAnswers(answers as Record<string, unknown>)
  const { error: rpcError } = await admin.rpc('grade_practice_attempt', {
    p_attempt_id: practiceAttemptId,
    p_answers: cleanAnswers,
    p_duration_seconds: rpcDuration,
  })

  if (rpcError) {
    const known = practiceErrorResponse(rpcError.message)
    if (known) return known
    console.error(`grade_practice_attempt loi: ${rpcError.code ?? '?'} ${rpcError.message ?? '?'}`)
    return json({ error: 'server_error' }, 500)
  }

  // `grade_practice_attempt` vừa ghi đè raw_correct/.../total_score vào hàng —
  // `buildPracticeReviewPayload` đọc lại ĐÚNG hàng đó để dựng `score`, cùng cổng
  // `_shared/practice-review-payload.ts` mà `practice-history?action=detail` dùng.
  // Không tự dựng `score`/payload thủ công ở đây nữa (Key Insights phase 02).
  try {
    const payload = await buildPracticeReviewPayload(admin, identity.studentId, practiceAttemptId)
    return json(payload)
  } catch (err) {
    if (err instanceof PracticeReviewDenied) return rejectIdentity()
    console.error(err instanceof Error ? err.message : String(err))
    return json({ error: 'server_error' }, 500)
  }
})
