/**
 * `sync-answers` — nhận snapshot đáp án của học sinh.
 *
 * Client gửi TOÀN BỘ map đáp án, không phải delta (CLAUDE.md §7). Snapshot đầy đủ
 * làm hàm này idempotent một cách tự nhiên: gửi lại cùng batch hai lần cho cùng
 * kết quả, nên nhịp 120s trùng với `visibilitychange` cũng không sao.
 *
 * KHÔNG yêu cầu JWT — học sinh không có tài khoản, token UUID trong body là định
 * danh duy nhất (`verify_jwt = false` trong config.toml).
 *
 * NEVER #4: `answered_at` do client khai bị BỎ QUA — xem `_shared/attempt-answers.ts`.
 *
 * KHÔNG trả về mảnh đề nào — chỉ `{ ok, syncedCount }`. Hàm này là đường một
 * chiều: đáp án đi vào, không có gì của đề đi ra.
 */
import { createClient } from 'npm:@supabase/supabase-js@2'
import { computeAttemptState, type AttemptTiming } from '../_shared/attempt-state.ts'
import { MAX_ANSWERS, upsertAnswers } from '../_shared/attempt-answers.ts'
import { handlePreflight, json, rejectToken, UUID_RE } from '../_shared/http.ts'

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  // `sendBeacon` gửi Content-Type `text/plain`, không phải `application/json`.
  // `req.json()` không quan tâm content type nên cả hai đường vào dùng chung code
  // này — đừng thêm kiểm tra content type, nó sẽ chặn đúng cái đường
  // `beforeunload` mà ta cần nhất.
  let body: { token?: unknown; answers?: unknown }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'bad_request', message: 'Body phải là JSON.' }, 400)
  }

  const token = body?.token
  if (typeof token !== 'string' || !UUID_RE.test(token)) return rejectToken()

  const rawAnswers = body?.answers
  if (rawAnswers === null || typeof rawAnswers !== 'object' || Array.isArray(rawAnswers)) {
    return json({ error: 'bad_request', message: 'answers phải là object.' }, 400)
  }
  if (Object.keys(rawAnswers as Record<string, unknown>).length > MAX_ANSWERS) {
    return json({ error: 'too_many_answers', message: 'Snapshot quá lớn.' }, 400)
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    // Runtime tự cấp biến này — không cấu hình tay (NEVER #7).
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  )

  const { data: attempt, error } = await supabase
    .from('exam_attempts')
    .select(
      'id, exam_id, status, expires_at, listening_started_at, ' +
        'reading_started_at, stall_credit_seconds',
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
  const state = computeAttemptState(attempt as AttemptTiming, exam, now)

  // Chưa bấm bắt đầu, hoặc token chết trước khi mở → không có gì để lưu.
  if (state.phase === 'expired' || state.phase === 'not_started') return rejectToken()

  // ── Đã nộp: KHÔNG ghi đè ──────────────────────────────────────────────────
  //
  // Nộp rồi mà vẫn nhận snapshot thì một tab cũ còn mở sẽ ghi đè bài đã chấm.
  // Trả 200 chứ không phải lỗi: với client thì "đã nộp" là kết cục thành công,
  // không có gì để thử lại.
  //
  // `phase: 'submitted'` là TÍN HIỆU BẮT BUỘC cho client: chỉ nhìn `res.ok` thì nó
  // sẽ hiện "Đã lưu" trong khi snapshot vừa bị bỏ — mất bài âm thầm kèm UI nói dối.
  // Xem `AttemptFinalizedError` trong `src/features/exam/exam-api.ts`.
  if (state.phase === 'submitted') {
    return json({ ok: true, syncedCount: 0, phase: 'submitted' })
  }

  // ── Quá deadline: VẪN NHẬN (clamp, không reject — CLAUDE.md §7) ────────────
  //
  // `server_synced_at` sẽ nằm sau deadline, và `grade_attempt` tự loại những dòng
  // đó khi chấm. Reject ở đây là mất trắng phần bài làm hợp lệ trước đó của học
  // sinh vì một request đến muộn.
  try {
    const outcome = await upsertAnswers(
      supabase,
      attempt.id,
      attempt.exam_id,
      rawAnswers as Record<string, unknown>,
      now,
    )
    return json({ ok: true, ...outcome })
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err))
    return json({ error: 'server_error' }, 500)
  }
})
