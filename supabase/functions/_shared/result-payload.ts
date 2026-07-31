/**
 * Payload trang kết quả. HAI MỨC, rẽ nhánh Ở SERVER.
 *
 * ─── VÌ SAO RẼ NHÁNH Ở ĐÂY, KHÔNG Ở CLIENT ─────────────────────────────────
 *
 * CLAUDE.md §8 chia làm hai mức: nộp xong thấy điểm ngay, còn `correct_answer` /
 * `explanation` / `transcript` chỉ thấy khi GV mở `review_unlocked_at`. Trả hết rồi
 * để React ẩn đi là không ẩn gì — DevTools → Network là thấy đủ.
 *
 * Nên nhánh nằm ở đây, và nhánh KHOÁ đi qua `assertNoSecretsInPayload` (nhánh MỞ
 * thì không — nó cố ý chứa bí mật). Sự bất đối xứng đó là điểm dễ sai nhất của cả
 * file này, và `verify:get-result` kiểm đúng nó.
 *
 * ─── VÌ SAO `review_unlocked_at` Ở `exam_attempts` ──────────────────────────
 *
 * Cờ trên `exams` là bẫy: dùng lại đề cho lớp sau mà quên tắt là lộ đáp án ngay từ
 * câu đầu (§4). Ở attempt thì GV bulk-update các attempt ĐÃ NỘP, không có đường sai.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { assertNoSecretsInPayload } from './assert-no-secrets.ts'
import { fetchExamForReview } from './exam-payload.ts'
import { signMediaPaths } from './signed-urls.ts'

export type AttemptForResult = {
  id: string
  exam_id: string
  review_unlocked_at: string | null
  submitted_at: string | null
}

type ScoreRow = {
  raw_listening: number | null
  raw_reading: number | null
  scaled_listening: number | null
  scaled_reading: number | null
  total_score: number | null
}

/** Số câu đúng / tổng số câu của một part. */
export type PartBreakdown = { part: number; total: number; correct: number }

/**
 * Đúng/sai của từng câu.
 *
 * `is_correct` là NULL với câu bị CLAMP (sync sau deadline — §7) và với câu không
 * trả lời. Cả hai đều tính là SAI, nên chỉ đếm `=== true`. Đừng đếm `!== false`.
 */
function buildBreakdown(
  questions: { id: string; part: number }[],
  answers: { question_id: string; is_correct: boolean | null }[],
): PartBreakdown[] {
  const correctByPart = new Map<number, number>()
  const partOf = new Map(questions.map((q) => [q.id, q.part]))

  for (const a of answers) {
    if (a.is_correct !== true) continue
    const part = partOf.get(a.question_id)
    if (part === undefined) continue // câu của đề khác — không thể, nhưng không đoán
    correctByPart.set(part, (correctByPart.get(part) ?? 0) + 1)
  }

  const totalByPart = new Map<number, number>()
  for (const q of questions) totalByPart.set(q.part, (totalByPart.get(q.part) ?? 0) + 1)

  return [...totalByPart.entries()]
    .sort(([a], [b]) => a - b)
    .map(([part, total]) => ({ part, total, correct: correctByPart.get(part) ?? 0 }))
}

export async function buildResultPayload(
  supabase: SupabaseClient,
  attempt: AttemptForResult,
): Promise<Record<string, unknown>> {
  const [scoreRes, questionsRes, answersRes] = await Promise.all([
    supabase
      .from('exam_attempts')
      .select('raw_listening, raw_reading, scaled_listening, scaled_reading, total_score')
      .eq('id', attempt.id)
      .single(),
    // CHỈ `id, part` — không đọc text/option/đáp án gì cả. Truy vấn này chỉ để đếm
    // theo part, nên nó không cần đi qua cổng `fetchExamForClient`: không có tham số
    // nào của nó có thể yêu cầu một cột bí mật.
    supabase.from('questions').select('id, part').eq('exam_id', attempt.exam_id),
    supabase
      .from('attempt_answers')
      .select('question_id, selected, is_correct')
      .eq('attempt_id', attempt.id),
  ])

  for (const [what, res] of [
    ['điểm', scoreRes],
    ['danh sách câu', questionsRes],
    ['đáp án đã lưu', answersRes],
  ] as const) {
    if (res.error) throw new Error(`Đọc ${what} thất bại: ${res.error.message}`)
  }

  const score = scoreRes.data as ScoreRow
  const questions = (questionsRes.data ?? []) as { id: string; part: number }[]
  const answers = (answersRes.data ?? []) as {
    question_id: string
    selected: string
    is_correct: boolean | null
  }[]

  const base = {
    phase: 'submitted' as const,
    // Client cần id để dọn `localStorage` của đúng lượt này. Không phải bí mật —
    // học sinh đã có nó suốt lúc làm bài. Cần thiết cho trường hợp cron auto-grade
    // chốt bài: lúc đó `doSubmit` không chạy nên không ai dọn.
    attemptId: attempt.id,
    submittedAt: attempt.submitted_at,
    score: {
      rawListening: score.raw_listening,
      rawReading: score.raw_reading,
      scaledListening: score.scaled_listening,
      scaledReading: score.scaled_reading,
      total: score.total_score,
    },
    breakdown: buildBreakdown(questions, answers),
  }

  // ── Nhánh KHOÁ ────────────────────────────────────────────────────────────
  if (attempt.review_unlocked_at === null) {
    const locked = { ...base, reviewUnlocked: false }
    // Lưới an toàn cuối. CHỈ ở nhánh này — nhánh mở cố ý chứa đúng những khoá đó.
    assertNoSecretsInPayload(locked)
    return locked
  }

  // ── Nhánh MỞ ──────────────────────────────────────────────────────────────
  const review = await fetchExamForReview(supabase, attempt.exam_id)
  // Sign CẢ audio: nghe lại đoạn mình làm sai là phần có giá trị nhất của việc xem lại
  // phần Nghe. Không sign thì `audio_url` thô đi ra client và vô dụng (thiếu token).
  const signed = await signMediaPaths(
    supabase,
    review.groups
      .flatMap((g) => [g.image_url, g.audio_url])
      .filter((u): u is string => u !== null),
  )

  const selectedByQuestion = new Map(answers.map((a) => [a.question_id, a]))

  return {
    ...base,
    reviewUnlocked: true,
    // `image_path`, không phải `image_url` — đường dẫn TƯƠNG ĐỐI kèm token, client
    // phải ghép base URL của mình (xem `signed-urls.ts`).
    groups: review.groups.map(({ image_url, audio_url, ...rest }) => ({
      ...rest,
      image_path: image_url !== null ? signed.get(image_url) ?? null : null,
      audio_path: audio_url !== null ? signed.get(audio_url) ?? null : null,
    })),
    questions: review.questions.map((q) => {
      const a = selectedByQuestion.get(q.id)
      return {
        ...q,
        selected: a?.selected ?? null,
        // Giữ nguyên NULL, không quy về `false`: "bị clamp / không trả lời" khác
        // "trả lời sai", và trang xem lại nói được sự khác biệt đó.
        isCorrect: a?.is_correct ?? null,
      }
    }),
  }
}
