/**
 * Dựng payload kết quả MỘT lượt luyện nghe điền từ TỪ SNAPSHOT — không đọc lại
 * `question_groups` hiện tại. GV sửa `dictation_template`/`transcript` sau khi học
 * viên đã nộp KHÔNG làm sai lịch sử của lượt đó (phase-04.md KI4).
 *
 * Chấm lại per-blank (`correct: boolean[]`) từ `marked_text` (chứa sẵn đáp án đúng
 * trong `[ ]`) + `answers` snapshot, bằng `parseMarkedText` + `normalizeAnswer` —
 * KHÔNG lưu `correct: boolean[]` trong DB (suy ra được từ hai cột đã có, lưu thêm
 * là một chỗ có thể LỆCH với `correct_count` nếu code chấm đổi sau này).
 *
 * Dùng CHUNG bởi `dictation-submit` (ngay sau khi INSERT) và
 * `dictation-history/detail-action.ts` (đọc lại lượt cũ) — một bản code cho cả
 * hai hình dạng response giống hệt nhau (DRY, cùng nguyên tắc
 * `practice-review-payload.ts`).
 */
import { normalizeAnswer } from '../../../src/lib/dictation/blank-transcript.ts'
import { parseMarkedText } from '../../../src/lib/dictation/marked-text.ts'

export type DictationAttemptRow = {
  id: string
  marked_text: string
  answers: unknown
  blanks_total: number
  correct_count: number
  duration_seconds: number
  submitted_at: string
}

export type DictationReviewPayload = {
  attemptId: string
  markedText: string
  answers: string[]
  correct: boolean[]
  correctCount: number
  blanksTotal: number
  durationSeconds: number
  submittedAt: string
}

export function buildDictationReviewPayload(row: DictationAttemptRow): DictationReviewPayload {
  const blanks = parseMarkedText(row.marked_text).filter(
    (t): t is Extract<typeof t, { kind: 'blank' }> => t.kind === 'blank',
  )
  const answers = Array.isArray(row.answers)
    ? row.answers.map((a) => (typeof a === 'string' ? a : String(a)))
    : []
  const correct = blanks.map((b, i) => normalizeAnswer(answers[i] ?? '') === normalizeAnswer(b.word))

  return {
    attemptId: row.id,
    markedText: row.marked_text,
    answers,
    correct,
    correctCount: correct.filter(Boolean).length,
    blanksTotal: row.blanks_total,
    durationSeconds: row.duration_seconds,
    submittedAt: row.submitted_at,
  }
}
