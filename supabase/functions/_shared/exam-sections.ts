/**
 * Học sinh được thấy nội dung nào ở thời điểm nào.
 *
 * ─── VÌ SAO PHẢI LỌC ────────────────────────────────────────────────────────
 *
 * Bản đầu (phase 04) gửi cả 200 câu ngay lần fetch đầu. Nghĩa là trong lúc đang
 * thi Listening, học sinh mở DevTools là đọc được trọn Part 5–7 — **45 phút trước
 * khi Reading được phép bắt đầu**. Không lộ `correct_answer` (NEVER #1 vẫn nguyên),
 * nhưng phá đúng mục đích của việc chia hai section có giờ riêng: em ấy có thể đọc
 * hết bài đọc trong lúc lẽ ra đang nghe.
 *
 * Đồng hồ không phải hàng rào cho chuyện này — dữ liệu mới là.
 *
 * Đánh đổi đã chấp nhận: mất kiến trúc "fetch một lần" của phase 04/05. Client
 * phải fetch lại ở biên chuyển section. Bù lại payload mỗi lần nhẹ hơn một nửa.
 */
import type { AttemptPhase } from './attempt-state.ts'
import type { ExamForClient } from './exam-payload.ts'

export const LISTENING_PARTS = [1, 2, 3, 4]
export const READING_PARTS = [5, 6, 7]

/**
 * Part được phép gửi ở phase này. Mảng rỗng = KHÔNG gửi nội dung đề nào.
 *
 * `not_started` trả rỗng có chủ đích: học sinh chưa bấm "Bắt đầu" nên đồng hồ chưa
 * chạy. Gửi câu hỏi Part 3/4 lúc đó là cho đọc trước VÔ THỜI HẠN — tệ hơn cả lỗ
 * Reading, vì không có gì đang đếm. Nội dung Listening về ở `start-listening`,
 * đúng lúc đồng hồ bắt đầu.
 */
export function partsForPhase(phase: AttemptPhase): number[] {
  switch (phase) {
    case 'listening':
      return LISTENING_PARTS
    case 'reading':
    case 'time_up':
      // Không trả lại Part 1–4: đã qua Listening thì không quay lại được (§6),
      // nên nội dung đó không còn việc gì ở client.
      return READING_PARTS
    case 'not_started':
    case 'submitted':
    case 'expired':
      return []
  }
}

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
