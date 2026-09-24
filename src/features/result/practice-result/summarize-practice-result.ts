/**
 * Tính tổng đúng/sai/bỏ qua + theo part từ payload xem lại luyện tập — HÀM THUẦN,
 * KHÔNG React. Dùng chung bởi `practice-result-view.tsx` và
 * `scripts/verify-practice-result-summary.ts` (phase 03, Key Insight 4).
 *
 * ─── BỎ QUA ≠ SAI ────────────────────────────────────────────────────────────
 *
 * `practice_answers` chỉ có hàng cho câu ĐÃ trả lời, và `is_correct` ở đó
 * `NOT NULL` (CLAUDE.md §4 — luyện tập không có clamp theo deadline như bài thi
 * cũ). Payload xem lại (`ReviewQuestion`) suy `selected: null` cho câu chưa trả
 * lời — nên phân loại chỉ cần ĐÚNG hai nhánh: `selected === null` là bỏ qua,
 * ngược lại đã chọn rồi thì `isCorrect === true` là đúng, còn lại là sai. Trạng
 * thái "gửi muộn" (`isCorrect === null` dù đã chọn) của `reviewStatus` dùng cho
 * bài thi cũ KHÔNG xảy ra ở luyện tập — không cần nhánh thứ tư.
 */
import type { ReviewQuestion } from '../result-types'

export type PracticeQuestionStatus = 'correct' | 'wrong' | 'skipped'

export type PartResultSummary = {
  part: number
  correct: number
  wrong: number
  skipped: number
  /** Toàn bộ số câu của part này, đã sắp tăng — KHÔNG chia theo trạng thái. */
  questionNos: number[]
}

export type PracticeResultSummary = {
  correct: number
  wrong: number
  skipped: number
  total: number
  /** 0-100, làm tròn. `total === 0` → 0 (không chia cho 0). */
  accuracy: number
  /** Sắp theo part tăng dần — đủ 7 part khi `scope='full'` (mọi part đều có câu). */
  byPart: PartResultSummary[]
}

export function classifyPracticeQuestion(q: ReviewQuestion): PracticeQuestionStatus {
  if (q.selected === null) return 'skipped'
  return q.isCorrect === true ? 'correct' : 'wrong'
}

export function summarizePracticeResult(questions: ReviewQuestion[]): PracticeResultSummary {
  const parts = [...new Set(questions.map((q) => q.part))].sort((a, b) => a - b)

  const byPart: PartResultSummary[] = parts.map((part) => {
    const rows = questions.filter((q) => q.part === part)
    let correct = 0
    let wrong = 0
    let skipped = 0
    for (const q of rows) {
      const status = classifyPracticeQuestion(q)
      if (status === 'correct') correct++
      else if (status === 'wrong') wrong++
      else skipped++
    }
    return {
      part,
      correct,
      wrong,
      skipped,
      questionNos: rows.map((q) => q.question_no).sort((a, b) => a - b),
    }
  })

  const correct = byPart.reduce((sum, p) => sum + p.correct, 0)
  const wrong = byPart.reduce((sum, p) => sum + p.wrong, 0)
  const skipped = byPart.reduce((sum, p) => sum + p.skipped, 0)
  const total = questions.length

  return {
    correct,
    wrong,
    skipped,
    total,
    accuracy: total > 0 ? Math.round((correct / total) * 100) : 0,
    byPart,
  }
}
