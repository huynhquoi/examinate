/**
 * `report-stall` — audio bị đứng vì mạng, cộng bù giờ. CLAUDE.md §6.
 *
 * Audio neo theo wall-clock server, nên khi buffer đói thì audio DỪNG mà đồng hồ
 * vẫn chạy: học sinh mất giờ oan mà không làm gì sai. Đây là chỗ trả lại phần đó.
 *
 * KHÔNG TIN SỐ CLIENT GỬI: cap 180s cưỡng chế trong SQL (`add_stall_credit`), không
 * phải ở đây. Client gửi 9999 vẫn chỉ tới 180. Cap đủ cứu mạng chập chờn thật, không
 * đủ để tự ngắt mạng xin thêm giờ — và theo NEVER #10 thì không đuổi theo xa hơn.
 *
 * Trả về deadline MỚI để client cập nhật đồng hồ ngay, không phải chờ lần fetch sau.
 */
import { createClient } from 'npm:@supabase/supabase-js@2'
import { lookupAttempt, recomputeState } from '../_shared/attempt-lookup.ts'
import { handlePreflight, json, rejectToken, UUID_RE } from '../_shared/http.ts'

/**
 * Trần cho MỘT báo cáo. Cap tổng là 180 (trong SQL); con số này chỉ chặn một
 * request rác đẩy số vô lý vào hàm SQL.
 */
const MAX_SECONDS_PER_REPORT = 180

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  let body: { token?: unknown; seconds?: unknown }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'bad_request', message: 'Body phải là JSON.' }, 400)
  }

  const token = body?.token
  if (typeof token !== 'string' || !UUID_RE.test(token)) return rejectToken()

  const raw = body?.seconds
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return json({ error: 'bad_request', message: 'seconds phải là số.' }, 400)
  }
  // Kẹp về [0, 180] trước khi vào DB. Số âm và số vô lý đều thành số hợp lệ ở đây;
  // cap TỔNG vẫn do SQL quyết định.
  const seconds = Math.min(MAX_SECONDS_PER_REPORT, Math.max(0, Math.floor(raw)))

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

  const { attempt, exam, state } = found

  // Chỉ bù khi đang nghe. Báo cáo đến muộn (đã sang Reading / đã nộp) bị bỏ, không
  // phải lỗi — client có thể bắn nốt một stall lúc chuyển section.
  if (state.phase !== 'listening') {
    return json({ ok: true, ignored: true, stallCreditSeconds: attempt.stall_credit_seconds })
  }

  const { data: credit, error } = await supabase.rpc('add_stall_credit', {
    p_attempt_id: attempt.id,
    p_seconds: seconds,
  })

  if (error) {
    // P0002 = attempt không còn ở phase Listening (đua với việc chuyển section).
    // Không phải lỗi server; chỉ là báo cáo đến muộn.
    if (error.code === 'P0002') {
      return json({ ok: true, ignored: true, stallCreditSeconds: attempt.stall_credit_seconds })
    }
    console.error(`add_stall_credit thất bại: ${error.code} ${error.message}`)
    return json({ error: 'server_error' }, 500)
  }

  // Deadline mới sau khi cộng bù — client cập nhật đồng hồ ngay.
  const fresh = await recomputeState(supabase, attempt.id, exam, now)

  return json({
    ok: true,
    stallCreditSeconds: credit as number,
    listeningDeadline: fresh?.state.listeningDeadline ?? null,
    secondsRemaining: fresh?.state.secondsRemaining ?? 0,
  })
})
