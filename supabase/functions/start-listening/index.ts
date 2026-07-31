/**
 * `start-listening` — học sinh bấm "Bắt đầu phần Nghe".
 *
 * ─── VÌ SAO TÁCH KHỎI `start-attempt` ───────────────────────────────────────
 *
 * Đây là mốc đồng hồ Listening BẮT ĐẦU CHẠY, và nó phải trùng với user gesture:
 *   · autoplay policy của browser đòi một gesture mới cho `play()` chạy
 *   · client cần preload Part 1 (~3 MB) TRƯỚC đã
 *
 * Nếu `start-attempt` đóng dấu lúc mở link (bản phase 04 làm vậy) thì học sinh mạng
 * yếu chờ preload 60s là mất 60s trong 45 phút — và `stall_credit` không bù được vì
 * audio chưa từng chạy để mà "đứng".
 *
 * Đây cũng là nơi nội dung Part 1–4 lần đầu về client: trước khi bấm, `start-attempt`
 * chỉ trả audio URL để preload, không trả câu hỏi nào (xem `exam-sections.ts` —
 * không có nó thì học sinh đọc trước Part 3/4 VÔ THỜI HẠN vì đồng hồ chưa chạy).
 */
import { createClient } from 'npm:@supabase/supabase-js@2'
import { lookupAttempt, recomputeState } from '../_shared/attempt-lookup.ts'
import { handlePreflight, json, rejectToken, UUID_RE } from '../_shared/http.ts'
import { buildSessionPayload } from '../_shared/session-payload.ts'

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

  let { attempt, state } = found
  const { exam, hasListening } = found

  if (state.phase === 'expired' || state.phase === 'submitted') return rejectToken()

  // Đề Reading-only: không có gì để nghe. Đây là lỗi lập trình phía client (nó
  // không nên hiện nút Bắt đầu), nên nói rõ thay vì im lặng.
  if (!hasListening) {
    return json({ error: 'no_listening', message: 'Đề này không có phần Nghe.' }, 400)
  }

  // ── Đóng dấu MỘT LẦN ──────────────────────────────────────────────────────
  //
  // `.is('listening_started_at', null)` là toàn bộ cơ chế chống gian lận ở đây:
  // bấm Bắt đầu lần thứ hai, hoặc F5 rồi bấm lại, KHÔNG dời được mốc. Không có
  // điều kiện này thì reload là cách xin thêm 45 phút.
  if (state.phase === 'not_started') {
    await supabase
      .from('exam_attempts')
      .update({ status: 'in_progress', listening_started_at: now.toISOString() })
      .eq('id', attempt.id)
      .is('listening_started_at', null)

    const fresh = await recomputeState(supabase, attempt.id, exam, now)
    if (!fresh) return json({ error: 'server_error' }, 500)
    attempt = fresh.attempt
    state = fresh.state
  }

  // Gọi lại khi đã đang nghe (hoặc đã sang Reading) → trả trạng thái hiện tại.
  // Idempotent: client F5 rồi bấm lại vẫn nhận payload đúng chỗ đang ở.
  try {
    return json(await buildSessionPayload(supabase, attempt, state))
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err))
    return json({ error: 'server_error' }, 500)
  }
})
