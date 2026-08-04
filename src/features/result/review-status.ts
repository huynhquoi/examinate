/**
 * Phân loại một câu trong bài đã chấm. MỘT nguồn duy nhất.
 *
 * Cả thẻ câu (`review-question-card.tsx`) và danh sách bên cạnh
 * (`review-navigator.tsx`) đều dùng hàm này. Hai chỗ tự phân loại là mở đường cho lưới
 * màu nói khác thẻ câu, và học sinh không biết tin cái nào.
 *
 * Ở file riêng (không phải file component) vì `react-refresh` chỉ hoạt động khi một
 * file chỉ export component.
 */
import type { ReviewQuestion } from './result-types'

/**
 * `null` khác `false`: `isCorrect === null` nghĩa là đã chọn nhưng gửi SAU deadline
 * nên bị clamp (§7) — không phải sai.
 */
export type ReviewStatus = 'correct' | 'wrong' | 'late' | 'blank'

export function reviewStatus(q: ReviewQuestion): ReviewStatus {
  if (q.isCorrect === true) return 'correct'
  if (q.selected === null) return 'blank'
  if (q.isCorrect === null) return 'late'
  return 'wrong'
}
