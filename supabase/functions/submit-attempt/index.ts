/**
 * `submit-attempt` — nhận snapshot cuối, chốt bài, chấm điểm.
 *
 * KHÔNG tự chấm: gọi RPC `grade_attempt` (plpgsql). Cron auto-grade gọi ĐÚNG hàm
 * đó — một implementation, hai đường vào (CLAUDE.md §7). Chấm ở hai nơi là chắc
 * chắn lệch.
 *
 * Trả về ĐIỂM, không trả `correct_answer`/`explanation` (NEVER #1). Xem lại từng
 * câu là việc của phase 09, và chỉ khi GV mở `review_unlocked_at` (§8).
 */
import { createClient } from 'npm:@supabase/supabase-js@2'
import { computeAttemptState, type AttemptTiming } from '../_shared/attempt-state.ts'
import { MAX_ANSWERS, upsertAnswers } from '../_shared/attempt-answers.ts'
import { handlePreflight, json, rejectToken, UUID_RE } from '../_shared/http.ts'

const SCORE_COLUMNS =
  'raw_listening, raw_reading, scaled_listening, scaled_reading, total_score'

/** Hình dạng điểm trả về client. Không có gì của đề ở đây. */
const toScore = (row: Record<string, unknown>) => ({
  rawListening: row.raw_listening,
  rawReading: row.raw_reading,
  scaledListening: row.scaled_listening,
  scaledReading: row.scaled_reading,
  total: row.total_score,
})

Deno.serve(async (req) => {
  const early = handlePreflight(req)
  if (early) return early

  let body: { token?: unknown; answers?: unknown }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'bad_request', message: 'Body phải là JSON.' }, 400)
  }

  const token = body?.token
  if (typeof token !== 'string' || !UUID_RE.test(token)) return rejectToken()

  // `answers` không bắt buộc: học sinh có thể đã sync hết ở nhịp trước.
  const rawAnswers = body?.answers ?? {}
  if (rawAnswers === null || typeof rawAnswers !== 'object' || Array.isArray(rawAnswers)) {
    return json({ error: 'bad_request', message: 'answers phải là object.' }, 400)
  }
  if (Object.keys(rawAnswers as Record<string, unknown>).length > MAX_ANSWERS) {
    return json({ error: 'too_many_answers', message: 'Snapshot quá lớn.' }, 400)
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  )

  const { data: attempt, error } = await supabase
    .from('exam_attempts')
    .select(
      'id, exam_id, status, expires_at, listening_started_at, ' +
        `reading_started_at, stall_credit_seconds, ${SCORE_COLUMNS}`,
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

  if (state.phase === 'expired' || state.phase === 'not_started') return rejectToken()

  // ── Đã nộp: trả lại điểm cũ, KHÔNG chấm lại ───────────────────────────────
  //
  // Bấm nộp hai lần, hoặc cron đã chốt trước khi học sinh kịp bấm. Với client thì
  // đây là kết cục thành công — trả điểm để màn hình đi tiếp, đừng báo lỗi.
  if (state.phase === 'submitted') {
    return json({ ok: true, alreadySubmitted: true, score: toScore(attempt) })
  }

  // ── Snapshot cuối ─────────────────────────────────────────────────────────
  //
  // Ghi TRƯỚC khi chấm. Ngược thứ tự thì `grade_attempt` chốt bài trong khi câu
  // vừa chọn còn chưa tới server.
  //
  // Quá deadline vẫn nhận (§7) — `grade_attempt` tự loại bằng `server_synced_at`.
  try {
    await upsertAnswers(
      supabase,
      attempt.id,
      attempt.exam_id,
      rawAnswers as Record<string, unknown>,
      now,
    )
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err))
    return json({ error: 'server_error' }, 500)
  }

  // ── Chấm ──────────────────────────────────────────────────────────────────
  const { error: gradeError } = await supabase.rpc('grade_attempt', {
    p_attempt_id: attempt.id,
  })

  if (gradeError) {
    console.error(`grade_attempt thất bại: ${gradeError.code} ${gradeError.message}`)

    // P0002 = `score_conversion` chưa nạp (xem migration 20260731100000).
    //
    // Bài làm ĐÃ an toàn trên server; chỉ việc quy đổi ra điểm là chưa làm được.
    // Nói đúng sự thật thay vì 500 chung chung — và attempt ở lại `in_progress`
    // nên cron sẽ tự chấm trong 5 phút sau khi GV nạp CSV.
    if (gradeError.code === 'P0002') {
      return json(
        {
          error: 'score_table_missing',
          message:
            'Bài của bạn đã được lưu, nhưng chưa quy đổi được điểm vì giáo viên ' +
            'chưa nạp bảng điểm. Điểm sẽ có sau, không cần làm lại.',
        },
        503,
      )
    }
    return json({ error: 'server_error' }, 500)
  }

  // Đọc lại điểm vừa ghi.
  const { data: graded } = await supabase
    .from('exam_attempts')
    .select(SCORE_COLUMNS)
    .eq('id', attempt.id)
    .single()

  return json({ ok: true, score: toScore(graded ?? {}) })
})
