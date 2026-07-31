/**
 * `start-attempt` — đổi token lấy đề.
 *
 * CỔNG DUY NHẤT đề đi ra client. Mọi thứ về NEVER #1 quyết định ở đây.
 *
 * KHÔNG yêu cầu JWT: học sinh không có tài khoản (CLAUDE.md §4). Định danh là
 * token UUID trong body. `verify_jwt = false` trong config.toml.
 *
 * Trả về lỗi CHUNG CHUNG khi token sai — không phân biệt "không tồn tại" với
 * "hết hạn". Phân biệt là cho người dò token biết họ đang dò đúng hướng.
 */
import { createClient } from 'npm:@supabase/supabase-js@2'
import {
  assertNoSecretsInPayload,
  fetchExamForClient,
} from '../_shared/exam-payload.ts'
import { signAudioParts, signImageUrls } from '../_shared/signed-urls.ts'
import { computeAttemptState, type AttemptTiming } from '../_shared/attempt-state.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  })

/** Một thông điệp duy nhất cho mọi trường hợp token không dùng được. */
const rejectToken = () =>
  json({ error: 'invalid_token', message: 'Link không hợp lệ hoặc đã hết hạn.' }, 403)

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  let token: unknown
  try {
    token = (await req.json())?.token
  } catch {
    return json({ error: 'bad_request', message: 'Body phải là JSON.' }, 400)
  }
  // Kiểm dạng UUID trước khi query: chặn dò bằng chuỗi rác, và tránh lỗi cast ở DB.
  if (typeof token !== 'string' || !UUID_RE.test(token)) return rejectToken()

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    // Edge Function runtime tự cấp biến này — không cấu hình tay (NEVER #7).
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  )

  // ── Token → attempt ───────────────────────────────────────────────────────
  const { data: attempt, error } = await supabase
    .from('exam_attempts')
    .select(
      'id, exam_id, student_id, status, expires_at, listening_started_at, ' +
        'reading_started_at, stall_credit_seconds, ' +
        'raw_listening, raw_reading, scaled_listening, scaled_reading, total_score',
    )
    .eq('token', token)
    .maybeSingle()

  if (error) return json({ error: 'server_error' }, 500)
  if (!attempt) return rejectToken()

  const { data: exam } = await supabase
    .from('exams')
    .select('duration_listening, duration_reading, is_published')
    .eq('id', attempt.exam_id)
    .single()

  if (!exam || !exam.is_published) return rejectToken()

  const now = new Date()
  let state = computeAttemptState(attempt as AttemptTiming, exam, now)

  if (state.phase === 'expired') return rejectToken()

  // ── Đã nộp: chỉ trả điểm, KHÔNG trả đề ────────────────────────────────────
  if (state.phase === 'submitted') {
    return json({
      phase: 'submitted',
      score: {
        rawListening: attempt.raw_listening,
        rawReading: attempt.raw_reading,
        scaledListening: attempt.scaled_listening,
        scaledReading: attempt.scaled_reading,
        total: attempt.total_score,
      },
    })
  }

  // ── Lần đầu mở link: đóng dấu mốc bắt đầu ─────────────────────────────────
  //
  // Số đếm nằm ở `count`, KHÔNG ở `data`. Với `head: true` thì `data` luôn null —
  // lấy `data` rồi so với 0 sẽ luôn ra "có Listening", kể cả đề Reading-only.
  const { count: audioPartCount, error: audioCountError } = await supabase
    .from('exam_audio_parts')
    .select('part', { count: 'exact', head: true })
    .eq('exam_id', attempt.exam_id)

  // FAIL-CLOSED. Đây là chỗ KHÔNG được đoán.
  //
  // Query này quyết định học sinh vào Listening hay vào thẳng Reading, và quyết
  // định đó được đóng dấu VĨNH VIỄN bằng `.is(col, null)` ngay bên dưới — gọi lại
  // không sửa được.
  //
  // Nếu nuốt lỗi: một blip mạng làm `count = null` → `(null ?? 0) > 0` = false →
  // đóng dấu `reading_started_at` → học sinh mất trắng 45 phút Listening, không có
  // đường hồi phục và không ai biết vì sao. Thà trả 500 để em ấy bấm lại.
  if (audioCountError) {
    console.error(`Đếm exam_audio_parts thất bại: ${audioCountError.message}`)
    return json({ error: 'server_error' }, 500)
  }

  if (state.phase === 'not_started') {
    // Đề Reading-only (chưa nhập audio) thì vào thẳng Reading.
    const hasListening = (audioPartCount ?? 0) > 0
    const patch = hasListening
      ? { status: 'in_progress', listening_started_at: now.toISOString() }
      : { status: 'in_progress', reading_started_at: now.toISOString() }

    // `is null` bảo đảm chỉ đóng dấu MỘT LẦN: gọi lại start-attempt không reset
    // đồng hồ. Không có điều kiện này thì reload là gian lận.
    const col = hasListening ? 'listening_started_at' : 'reading_started_at'
    const { data: updated } = await supabase
      .from('exam_attempts')
      .update(patch)
      .eq('id', attempt.id)
      .is(col, null)
      .select('status, listening_started_at, reading_started_at, stall_credit_seconds, expires_at')
      .maybeSingle()

    state = computeAttemptState((updated ?? attempt) as AttemptTiming, exam, now)
  }

  // ── Listening vừa hết giờ → đóng dấu sang Reading ─────────────────────────
  if (state.mustStampReadingStartAt !== null) {
    const { data: updated } = await supabase
      .from('exam_attempts')
      .update({ reading_started_at: state.mustStampReadingStartAt })
      .eq('id', attempt.id)
      .is('reading_started_at', null)
      .select('status, listening_started_at, reading_started_at, stall_credit_seconds, expires_at')
      .maybeSingle()

    state = computeAttemptState((updated ?? attempt) as AttemptTiming, exam, now)
  }

  // ── Đề (đã strip) + media ─────────────────────────────────────────────────
  const examData = await fetchExamForClient(supabase, attempt.exam_id)

  const [signedAudio, signedImages] = await Promise.all([
    signAudioParts(supabase, examData.audioParts),
    signImageUrls(
      supabase,
      examData.groups.map((g) => g.image_url).filter((u): u is string => u !== null),
    ),
  ])

  // `image_path` chứ không phải `image_url`: giá trị là đường dẫn TƯƠNG ĐỐI kèm
  // token, client phải ghép với base URL của mình. Đổi tên để không ai lỡ gán
  // thẳng vào <img src>.
  const groups = examData.groups.map(({ image_url, ...rest }) => ({
    ...rest,
    image_path: image_url !== null ? signedImages.get(image_url) ?? null : null,
  }))

  // ── Đáp án đã sync trước đó, để resume trên máy khác ──────────────────────
  const { data: saved } = await supabase
    .from('attempt_answers')
    .select('question_id, selected')
    .eq('attempt_id', attempt.id)

  const payload = {
    phase: state.phase,
    attemptId: attempt.id,
    exam: examData.exam,
    groups,
    questions: examData.questions,
    audioParts: signedAudio,
    timing: {
      serverNow: now.toISOString(),
      listeningDeadline: state.listeningDeadline,
      readingDeadline: state.readingDeadline,
      secondsRemaining: state.secondsRemaining,
      listeningOffsetSeconds: state.listeningOffsetSeconds,
    },
    savedAnswers: Object.fromEntries((saved ?? []).map((a) => [a.question_id, a.selected])),
  }

  // Lưới an toàn cuối. Thà 500 còn hơn lộ đáp án.
  try {
    assertNoSecretsInPayload(payload)
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err))
    return json({ error: 'server_error' }, 500)
  }

  return json(payload)
})
