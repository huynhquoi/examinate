/**
 * Nhận snapshot đáp án và ghi vào `attempt_answers`. CLAUDE.md §7.
 *
 * Dùng chung bởi `sync-answers` (nhịp nền) và `submit-attempt` (snapshot cuối) —
 * hai đường vào, một implementation. Viết hai lần thì luật lọc câu và luật
 * NEVER #4 sẽ trôi khỏi nhau.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

/**
 * Trần số câu trong một snapshot. Đề dài nhất 200 câu; con số này chỉ để một
 * request rác không bắt server đọc hàng triệu dòng.
 */
export const MAX_ANSWERS = 500

const VALID = new Set(['A', 'B', 'C', 'D'])

export type UpsertOutcome = {
  syncedCount: number
  rejectedCount: number
}

/**
 * Lọc rồi upsert. Trả số câu nhận và số câu bị loại.
 *
 * ─── VÌ SAO PHẢI LỌC THEO `exam_id` ────────────────────────────────────────
 *
 * FK `question_id → questions(id)` chỉ bảo đảm câu TỒN TẠI, không bảo đảm nó
 * thuộc đề của attempt này. Không lọc thì một id lấy từ đề khác vẫn insert được,
 * và `grade_attempt` sẽ chấm trên những dòng lạc đó.
 *
 * Câu lạ bị loại LẺ (đếm vào `rejectedCount`), KHÔNG reject cả batch: một id rác
 * không được làm mất 199 câu hợp lệ còn lại.
 */
export async function upsertAnswers(
  supabase: SupabaseClient,
  attemptId: string,
  examId: string,
  rawAnswers: Record<string, unknown>,
  now: Date,
): Promise<UpsertOutcome> {
  const entries = Object.entries(rawAnswers)
  if (entries.length === 0) return { syncedCount: 0, rejectedCount: 0 }

  // Đọc kèm `part` để kiểm luật Part 2 chỉ có A/B/C (§3).
  const { data: examQuestions, error } = await supabase
    .from('questions')
    .select('id, part')
    .eq('exam_id', examId)

  if (error) throw new Error(`Đọc questions thất bại: ${error.message}`)

  const partById = new Map<string, number>((examQuestions ?? []).map((q) => [q.id, q.part]))

  const rows: {
    attempt_id: string
    question_id: string
    selected: string
    server_synced_at: string
  }[] = []
  let rejected = 0

  for (const [questionId, selected] of entries) {
    const part = partById.get(questionId)
    if (part === undefined) {
      rejected++ // không thuộc đề này, hoặc id rác
      continue
    }
    if (typeof selected !== 'string' || !VALID.has(selected)) {
      rejected++
      continue
    }
    if (part === 2 && selected === 'D') {
      rejected++ // Part 2 chỉ có A/B/C — 'D' là client bịa
      continue
    }

    rows.push({
      attempt_id: attemptId,
      question_id: questionId,
      selected,
      // Server tự đóng dấu. `answered_at` client gửi KHÔNG được đọc tới ở bất kỳ
      // đâu trong hàng này (NEVER #4) — nó chỉ để hiển thị, không để chấm.
      server_synced_at: now.toISOString(),
    })
  }

  if (rows.length === 0) return { syncedCount: 0, rejectedCount: rejected }

  // Upsert theo PK `(attempt_id, question_id)` → idempotent: gửi lại cùng batch
  // hai lần cho cùng kết quả.
  //
  // CỐ Ý không đụng `is_correct`: cột đó do `grade_attempt` ghi. Set null mỗi lần
  // sync là xoá kết quả cron đã chấm.
  const { error: upErr } = await supabase
    .from('attempt_answers')
    .upsert(rows, { onConflict: 'attempt_id,question_id' })

  if (upErr) throw new Error(`upsert attempt_answers thất bại: ${upErr.message}`)

  return { syncedCount: rows.length, rejectedCount: rejected }
}
