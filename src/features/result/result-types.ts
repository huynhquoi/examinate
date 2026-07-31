/**
 * Hình dạng payload của `get-result`. Hai mức, khớp §8.
 *
 * Cố ý KHAI LẠI độc lập với `supabase/functions/_shared/result-payload.ts` — cùng lý
 * do như `exam-types.ts`: file đó là Deno và import `npm:@supabase/supabase-js@2`,
 * kéo vào bundle Vite là vỡ. Hợp đồng giữa hai bên được cưỡng chế bằng
 * `verify:get-result` chạy trên đường dây thật, không bằng type dùng chung.
 *
 * `reviewUnlocked` là discriminant: khi `false` thì KHÔNG có `questions`/`groups`, và
 * đó là điều kiện do SERVER quyết (không phải client tự ẩn).
 */

/** Số câu đúng / tổng của một part. */
export type PartBreakdown = {
  part: number
  total: number
  correct: number
}

export type ResultScore = {
  rawListening: number | null
  rawReading: number | null
  scaledListening: number | null
  scaledReading: number | null
  total: number | null
}

export type ReviewGroup = {
  id: string
  part: number
  order_index: number
  /** Tương đối kèm token — ghép qua `mediaUrl()` (xem `exam-api.ts`). */
  image_path: string | null
  passages: string[]
  transcript: string | null
  /**
   * Audio của group, đã sign. `null` với Part 5–7.
   *
   * Nghe lại đoạn mình làm sai là phần có giá trị nhất của việc xem lại phần Nghe —
   * transcript nói cho biết họ nói GÌ, audio nói cho biết vì sao mình nghe không ra.
   */
  audio_path: string | null
  audio_duration_seconds: number | null
}

export type ReviewQuestion = {
  id: string
  group_id: string
  part: number
  question_no: number
  question_text: string | null
  option_a: string | null
  option_b: string | null
  option_c: string | null
  option_d: string | null
  correct_answer: string
  explanation: string | null
  /** Đáp án học sinh đã chọn. `null` = không trả lời. */
  selected: string | null
  /**
   * `null` KHÁC `false`: null là không trả lời hoặc bị clamp vì sync sau deadline
   * (§7); false là trả lời sai. Trang xem lại nói rõ hai thứ đó.
   */
  isCorrect: boolean | null
}

type ResultBase = {
  phase: 'submitted'
  /** Để dọn `localStorage` của đúng lượt này. */
  attemptId: string
  submittedAt: string | null
  score: ResultScore
  breakdown: PartBreakdown[]
}

export type LockedResult = ResultBase & { reviewUnlocked: false }

export type UnlockedResult = ResultBase & {
  reviewUnlocked: true
  groups: ReviewGroup[]
  questions: ReviewQuestion[]
}

export type ExamResult = LockedResult | UnlockedResult

export const isUnlocked = (r: ExamResult): r is UnlockedResult => r.reviewUnlocked
