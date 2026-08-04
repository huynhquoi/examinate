/**
 * `dev-skip-listening` — LỐI TẮT CHỈ DÙNG KHI PHÁT TRIỂN.
 *
 * Dời `listening_started_at` về đúng chỗ để hạn phần Nghe rơi vào NGAY BÂY GIỜ, nên
 * lần gọi `start-attempt` kế tiếp chuyển sang phần Đọc. Người test không phải nghe hết
 * 45 phút băng để tới được phần Đọc / nộp bài / xem điểm.
 *
 * ════════════════════════════════════════════════════════════════════════════
 * BA LỚP CHỐT, THIẾU MỘT LÀ KHÔNG CHẠY
 * ════════════════════════════════════════════════════════════════════════════
 *
 * Đây là đường NGUY HIỂM NHẤT trong cả dự án: nó viết vào mốc thời gian mà toàn bộ
 * việc chấm điểm dựa vào (NEVER #3, #4). Lọt lên production là học sinh tự nhảy hết
 * phần nghe, và điểm Listening thành vô nghĩa.
 *
 *   1. `SUPABASE_URL` phải là instance LOCAL. Đây là lớp CỨNG: nó không phụ thuộc
 *      biến môi trường nào cả, nên không ai cấu hình sai được. Trên hosted, URL là
 *      `https://<ref>.supabase.co` → từ chối, bất kể secret đặt gì.
 *
 *   2. Secret `DEV_SHORTCUTS=true` phải có. Đặt trong `[edge_runtime.secrets]` của
 *      `config.toml` — file đó CHỈ dùng cho local, `supabase functions deploy` không
 *      đẩy nó lên. Lớp này để lối tắt không bật sẵn kể cả ở local.
 *
 *   3. Nút gọi nó chỉ render khi `import.meta.env.DEV` — Vite thay bằng `false` lúc
 *      build nên code bị loại hẳn khỏi bundle production (`verify:student-bundle`
 *      kiểm điều đó bằng marker).
 *
 * Lớp 3 dễ vô tình phá nhất (ai đó đổi điều kiện render). Lớp 1 là lớp thật sự giữ.
 */
import { createClient } from 'npm:@supabase/supabase-js@2'
import { effectiveListeningSeconds } from '../_shared/attempt-state.ts'
import { handlePreflight, json } from '../_shared/http.ts'
import { computeSkipTargetOffset, type SkipMode } from './compute-skip-target.ts'
import { isLocalInstance } from './is-local-instance.ts'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''

  // ── Lớp 1: chỉ local ──────────────────────────────────────────────────────
  if (!isLocalInstance(supabaseUrl)) {
    // 404 chứ không 403: trên production function này coi như KHÔNG TỒN TẠI.
    return json({ error: 'not_found' }, 404)
  }
  // ── Lớp 2: phải bật rõ ràng ───────────────────────────────────────────────
  if (Deno.env.get('DEV_SHORTCUTS') !== 'true') {
    return json(
      {
        error: 'disabled',
        message:
          'Lối tắt dev đang TẮT. Bật bằng [edge_runtime.secrets] DEV_SHORTCUTS = "true" ' +
          'trong supabase/config.toml rồi npm run db:stop && npm run db:start.',
      },
      403,
    )
  }

  let token: unknown
  let mode: SkipMode = 'all'
  try {
    const body = await req.json()
    token = body?.token
    // `all` mặc định: nút cũ không gửi `mode`.
    if (body?.mode === 'segment') mode = 'segment'
  } catch {
    return json({ error: 'bad_request', message: 'Body phải là JSON.' }, 400)
  }
  if (typeof token !== 'string' || !UUID_RE.test(token)) {
    return json({ error: 'bad_request', message: 'token không hợp lệ.' }, 400)
  }

  const supabase = createClient(
    supabaseUrl,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  )

  const { data: attempt } = await supabase
    .from('exam_attempts')
    .select('id, exam_id, status, listening_started_at, reading_started_at, stall_credit_seconds')
    .eq('token', token)
    .maybeSingle()
  if (!attempt) return json({ error: 'not_found', message: 'Không thấy attempt.' }, 404)
  if (attempt.status === 'submitted') {
    return json({ error: 'already_submitted', message: 'Bài đã nộp.' }, 409)
  }
  if (attempt.reading_started_at !== null) {
    return json({ ok: true, note: 'Đã ở phần Đọc, không cần bỏ qua.' })
  }
  if (attempt.listening_started_at === null) {
    return json(
      { error: 'not_started', message: 'Bấm "Bắt đầu" cho phần Nghe trước đã.' },
      409,
    )
  }

  const { data: exam } = await supabase
    .from('exams')
    .select('duration_listening, duration_reading')
    .eq('id', attempt.exam_id)
    .single()
  if (!exam) return json({ error: 'not_found' }, 404)

  const { data: audio } = await supabase
    .from('question_groups')
    .select('id, part, order_index, audio_duration_seconds')
    .eq('exam_id', attempt.exam_id)
    .not('audio_url', 'is', null)

  const segments = (audio ?? []).map((g) => ({
    groupId: g.id as string,
    part: g.part as number,
    orderIndex: g.order_index as number,
    // Phép tính chỉ cần độ dài; đường dẫn không liên quan tới việc dời mốc.
    path: '',
    durationSeconds: (g.audio_duration_seconds as number | null) ?? 0,
  }))
  const audioSeconds = segments.reduce((n, g) => n + g.durationSeconds, 0)

  const listeningSeconds = effectiveListeningSeconds({
    duration_listening: exam.duration_listening as number,
    duration_reading: exam.duration_reading as number,
    listening_audio_seconds: audioSeconds,
  })
  const stall = (attempt.stall_credit_seconds as number | null) ?? 0

  // Offset hiện tại, tính ĐÚNG như `attempt-state` tính (kẹp trong [0, trần]).
  const elapsed = Math.floor(
    (Date.now() - new Date(attempt.listening_started_at as string).getTime()) / 1000,
  )
  const offsetSeconds = Math.min(listeningSeconds, Math.max(0, elapsed - stall))

  const target = computeSkipTargetOffset(mode, { segments, offsetSeconds, listeningSeconds })
  if (target === null) {
    return json({ ok: true, note: 'Đã qua hết audio, không còn đoạn nào để bỏ qua.' })
  }

  /**
   * Đổi offset đích thành mốc thời gian: `offset = elapsed − stall`, nên
   * `listening_started_at = now − target − stall`.
   *
   * Với `mode = 'all'`, target vượt trần 2 giây nên hạn Nghe rơi vào quá khứ VỪA ĐỦ.
   * Dời xa hơn là tự bắn vào chân: `attempt-state` đóng dấu `reading_started_at` bằng
   * chính hạn Nghe, nên hạn ở quá khứ 45 phút thì phần Đọc hết giờ luôn → `time_up`.
   */
  const shifted = new Date(Date.now() - (target + stall) * 1000)
  const { error } = await supabase
    .from('exam_attempts')
    .update({ listening_started_at: shifted.toISOString() })
    .eq('id', attempt.id)
  if (error) return json({ error: 'db_error', message: error.message }, 500)

  return json({
    ok: true,
    mode,
    listeningStartedAt: shifted.toISOString(),
    offsetBefore: offsetSeconds,
    offsetAfter: target,
    skippedSeconds: target - offsetSeconds,
  })
})
