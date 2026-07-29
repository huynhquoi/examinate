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
 * NEVER #4: `answered_at` do client khai bị BỎ QUA hoàn toàn ở đây. Server tự
 * đóng dấu `server_synced_at`, và phase 06 chỉ tin cột đó khi chấm.
 *
 * KHÔNG trả về mảnh đề nào — chỉ `{ ok, syncedCount }`. Hàm này là đường một
 * chiều: đáp án đi vào, không có gì của đề đi ra.
 */
import { createClient } from 'npm:@supabase/supabase-js@2'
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

/** Một thông điệp duy nhất — không cho người dò token biết họ đang đúng hướng. */
const rejectToken = () =>
  json({ error: 'invalid_token', message: 'Link không hợp lệ hoặc đã hết hạn.' }, 403)

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Trần số câu trong một snapshot. Đề dài nhất là 200 câu; con số này chỉ để một
 * request rác không bắt server đọc hàng triệu dòng.
 */
const MAX_ANSWERS = 500

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  // `sendBeacon` gửi Content-Type `text/plain`, không phải `application/json`.
  // `req.json()` không quan tâm content type nên cả hai đường vào dùng chung
  // code này — đừng thêm kiểm tra content type, nó sẽ chặn đúng cái đường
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

  const entries = Object.entries(rawAnswers as Record<string, unknown>)
  if (entries.length > MAX_ANSWERS) {
    return json({ error: 'too_many_answers', message: 'Snapshot quá lớn.' }, 400)
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    // Runtime tự cấp biến này — không cấu hình tay (NEVER #7).
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  )

  // ── Token → attempt ───────────────────────────────────────────────────────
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
  // và tab cũ không có việc gì phải thử lại.
  if (state.phase === 'submitted') {
    return json({ ok: true, syncedCount: 0, phase: 'submitted' })
  }

  // ── Quá deadline: VẪN NHẬN (clamp, không reject — CLAUDE.md §7) ────────────
  //
  // `server_synced_at` sẽ nằm sau deadline, và phase 06 tự loại những dòng đó khi
  // chấm. Reject ở đây là mất trắng phần bài làm hợp lệ trước đó của học sinh vì
  // một request đến muộn.

  // ── Lọc: chỉ nhận câu THUỘC ĐỀ NÀY ────────────────────────────────────────
  //
  // FK `question_id → questions(id)` chỉ bảo đảm câu đó TỒN TẠI, không bảo đảm nó
  // thuộc đề của attempt này. Không lọc thì một id câu hỏi lấy từ đề khác vẫn
  // insert được, và phase 06 sẽ chấm trên những dòng lạc đó.
  //
  // Đọc `part` cùng lúc để kiểm đáp án D của Part 2 ở dưới.
  const { data: examQuestions, error: qErr } = await supabase
    .from('questions')
    .select('id, part')
    .eq('exam_id', attempt.exam_id)

  if (qErr) return json({ error: 'server_error' }, 500)

  const partById = new Map<string, number>((examQuestions ?? []).map((q) => [q.id, q.part]))

  const VALID = new Set(['A', 'B', 'C', 'D'])
  const rows: { attempt_id: string; question_id: string; selected: string; server_synced_at: string }[] = []
  let rejected = 0

  for (const [questionId, selected] of entries) {
    const part = partById.get(questionId)
    // Câu không thuộc đề này, hoặc id rác.
    if (part === undefined) {
      rejected++
      continue
    }
    if (typeof selected !== 'string' || !VALID.has(selected)) {
      rejected++
      continue
    }
    // Part 2 chỉ có A/B/C (§3). Đáp án D ở đây là client bịa.
    if (part === 2 && selected === 'D') {
      rejected++
      continue
    }

    rows.push({
      attempt_id: attempt.id,
      question_id: questionId,
      selected,
      // Server đóng dấu. `answered_at` client gửi KHÔNG được đọc tới —
      // nó không xuất hiện ở bất kỳ đâu trong hàng này (NEVER #4).
      server_synced_at: now.toISOString(),
    })
  }

  if (rows.length === 0) return json({ ok: true, syncedCount: 0, rejectedCount: rejected })

  // ── Upsert theo PK `(attempt_id, question_id)` → idempotent ────────────────
  //
  // Cố ý KHÔNG set `is_correct`: cột đó do hàm chấm điểm ghi (phase 06). Ghi
  // null vào đây mỗi lần sync là xoá kết quả chấm của cron nếu học sinh đổi ý sau.
  const { error: upErr } = await supabase
    .from('attempt_answers')
    .upsert(rows, { onConflict: 'attempt_id,question_id' })

  if (upErr) {
    console.error(`upsert attempt_answers thất bại: ${upErr.message}`)
    return json({ error: 'server_error' }, 500)
  }

  return json({ ok: true, syncedCount: rows.length, rejectedCount: rejected })
})
