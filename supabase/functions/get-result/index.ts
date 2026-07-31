/**
 * `get-result` — điểm sau khi nộp, và bài xem lại NẾU GV đã mở.
 *
 * ─── ĐÂY LÀ LỐI RA DUY NHẤT CỦA `correct_answer` ────────────────────────────
 *
 * Mọi thay đổi ở file này phải được soi kỹ hơn code khác. Ba điều kiện, thiếu một
 * là vi phạm NEVER #1 hoặc §8:
 *
 *   1. token hợp lệ                → bằng không: 403, không nói vì sao
 *   2. `phase === 'submitted'`     → bằng không: 403, KHÔNG lộ điểm giữa giờ thi
 *   3. `review_unlocked_at` ≠ NULL → bằng không: payload chỉ có điểm
 *
 * Điều kiện 3 KHÔNG suy ra được từ điều kiện 2. `status = 'submitted'` một mình
 * nghĩa là em nộp sớm có đáp án đầy đủ trong tay khi lớp còn đang thi (§8).
 *
 * KHÔNG yêu cầu JWT: học sinh không có tài khoản (§4). Token trong body là định danh.
 */
import { createClient } from 'npm:@supabase/supabase-js@2'
import { lookupAttempt } from '../_shared/attempt-lookup.ts'
import { handlePreflight, json, rejectToken, UUID_RE } from '../_shared/http.ts'
import { buildResultPayload } from '../_shared/result-payload.ts'

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  let token: unknown
  try {
    token = (await req.json())?.token
  } catch {
    return json({ error: 'bad_request', message: 'Body phải là JSON.' }, 400)
  }
  if (typeof token !== 'string' || !UUID_RE.test(token)) return rejectToken()

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  )

  const now = new Date()
  const found = await lookupAttempt(supabase, token, now)
  if (!found.ok) {
    return found.reason === 'invalid' ? rejectToken() : json({ error: 'server_error' }, 500)
  }

  // CHƯA nộp thì không có kết quả để xem. Trả cùng một thông điệp với token sai —
  // "chưa nộp" và "token sai" không cần phân biệt với người gọi, và phân biệt thì
  // thành một oracle nói cho biết token nào đang có bài thi dở.
  if (found.state.phase !== 'submitted') return rejectToken()

  // Đọc riêng hai cột mà `lookupAttempt` không lấy: nó phục vụ đường ĐANG THI nên
  // không có lý do gì để biết về review.
  const { data: flags, error: flagError } = await supabase
    .from('exam_attempts')
    .select('review_unlocked_at, submitted_at')
    .eq('id', found.attempt.id)
    .single()

  // FAIL-CLOSED: query này quyết định đáp án có được gửi đi hay không. Lỗi tạm thời
  // mà đoán "chắc là đã mở" thì cả lớp có đáp án giữa giờ thi.
  if (flagError || !flags) return json({ error: 'server_error' }, 500)

  try {
    return json(
      await buildResultPayload(supabase, {
        id: found.attempt.id,
        exam_id: found.attempt.exam_id,
        review_unlocked_at: flags.review_unlocked_at,
        submitted_at: flags.submitted_at,
      }),
    )
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err))
    return json({ error: 'server_error' }, 500)
  }
})
