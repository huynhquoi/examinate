/**
 * `start-attempt` — đổi token lấy TRẠNG THÁI + nội dung đang được phép thấy.
 *
 * CỔNG DUY NHẤT đề đi ra client. Mọi thứ về NEVER #1 quyết định ở đây và ở
 * `_shared/exam-payload.ts`.
 *
 * Gọi được BẤT KỲ LÚC NÀO, idempotent: mở link, F5, và cả lúc chuyển section
 * Listening → Reading (client fetch lại để lấy Part 5–7 — xem `exam-sections.ts`).
 *
 * KHÔNG yêu cầu JWT: học sinh không có tài khoản (CLAUDE.md §4). Định danh là token
 * UUID trong body. `verify_jwt = false` trong config.toml.
 *
 * Trả lỗi CHUNG CHUNG khi token sai — không phân biệt "không tồn tại" với "hết hạn".
 * Phân biệt là cho người dò token biết họ đang dò đúng hướng.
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
  // Kiểm dạng UUID trước khi query: chặn dò bằng chuỗi rác, tránh lỗi cast ở DB.
  if (typeof token !== 'string' || !UUID_RE.test(token)) return rejectToken()

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    // Edge Function runtime tự cấp biến này — không cấu hình tay (NEVER #7).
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

  if (state.phase === 'expired') return rejectToken()

  // ── Đã nộp: chỉ trả điểm, KHÔNG trả đề (§8) ───────────────────────────────
  if (state.phase === 'submitted') {
    const { data: score } = await supabase
      .from('exam_attempts')
      .select('raw_listening, raw_reading, scaled_listening, scaled_reading, total_score')
      .eq('id', attempt.id)
      .single()

    return json({
      phase: 'submitted',
      score: {
        rawListening: score?.raw_listening ?? null,
        rawReading: score?.raw_reading ?? null,
        scaledListening: score?.scaled_listening ?? null,
        scaledReading: score?.scaled_reading ?? null,
        total: score?.total_score ?? null,
      },
    })
  }

  // ── Lần đầu mở link ───────────────────────────────────────────────────────
  //
  // Đề CÓ audio: KHÔNG đóng dấu gì. Đồng hồ Listening chỉ chạy khi học sinh bấm
  // "Bắt đầu" (`start-listening`).
  //
  // Vì sao không đóng dấu ở đây: nút Bắt đầu là user gesture bắt buộc để qua
  // autoplay policy, và client cần preload Part 1 trước đã (~3 MB). Đóng dấu lúc
  // mở link thì học sinh mạng yếu chờ preload 60s là mất 60s trong 45 phút — mà
  // `stall_credit` không bù được, vì audio chưa từng chạy để mà "đứng".
  //
  // Đề Reading-only: đóng dấu NGAY. Không có audio thì không cần gesture nào, và
  // để `not_started` thì màn hình chẳng có gì hiển thị.
  if (state.phase === 'not_started' && !hasListening) {
    // `is null` bảo đảm chỉ đóng dấu MỘT LẦN: gọi lại không reset đồng hồ. Không có
    // điều kiện này thì reload là cách gian lận.
    await supabase
      .from('exam_attempts')
      .update({ status: 'in_progress', reading_started_at: now.toISOString() })
      .eq('id', attempt.id)
      .is('reading_started_at', null)

    const fresh = await recomputeState(supabase, attempt.id, exam, now)
    if (!fresh) return json({ error: 'server_error' }, 500)
    attempt = fresh.attempt
    state = fresh.state
  }

  // ── Listening vừa hết giờ → đóng dấu sang Reading ─────────────────────────
  //
  // Neo vào thời điểm Listening THỰC SỰ kết thúc, không phải lúc học sinh tình cờ
  // reload — bằng không đóng tab 3 tiếng rồi mở lại sẽ được tặng thêm 75 phút.
  if (state.mustStampReadingStartAt !== null) {
    await supabase
      .from('exam_attempts')
      .update({ reading_started_at: state.mustStampReadingStartAt })
      .eq('id', attempt.id)
      .is('reading_started_at', null)

    const fresh = await recomputeState(supabase, attempt.id, exam, now)
    if (!fresh) return json({ error: 'server_error' }, 500)
    attempt = fresh.attempt
    state = fresh.state
  }

  try {
    return json(await buildSessionPayload(supabase, attempt, state))
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err))
    return json({ error: 'server_error' }, 500)
  }
})
