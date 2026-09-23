/**
 * Part nào thuộc section Nghe/Đọc, và lọc đề về đúng phạm vi đã chọn.
 *
 * Phase 01 đã gỡ `partsForPhase` (lọc theo pha của MỘT lượt thi thật —
 * `not_started`/`listening`/`reading`/... — bảng lượt thi mà nó dựa vào đã bị
 * drop cùng chế độ thi). Luyện tập không có "pha" kiểu đó: `filterToParts`
 * dưới đây lọc theo `scope`/`parts` của một lượt luyện tập, dùng ở
 * `practice-review-payload.ts`.
 */
import type { ExamForClient } from './exam-payload.ts'

export const LISTENING_PARTS = [1, 2, 3, 4]
export const READING_PARTS = [5, 6, 7]

/**
 * Giữ lại đúng những group/question thuộc `parts`.
 *
 * Lọc ở đây, KHÔNG thêm tham số `parts` vào `fetchExamForClient`. Hàm đó là cổng
 * duy nhất chặn NEVER #1 và cả giá trị của nó nằm ở chỗ "không nhận tham số nào" —
 * thêm tham số vào là mở đường cho một tham số khác sau này. Đọc thừa 100 dòng rồi
 * bỏ là cái giá rẻ để giữ cổng đó nguyên vẹn.
 */
export function filterToParts(
  exam: ExamForClient,
  parts: number[],
): Pick<ExamForClient, 'groups' | 'questions'> {
  const allow = new Set(parts)
  return {
    groups: exam.groups.filter((g) => allow.has(g.part)),
    questions: exam.questions.filter((q) => allow.has(q.part)),
  }
}
