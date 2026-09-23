/**
 * Hình dạng câu hỏi/nhóm câu phía client — dùng chung bởi `answer-options.tsx` và
 * `question-group.tsx` (luyện tập tái dùng nguyên vẹn hai component này, chỉ khác
 * nguồn dữ liệu: `PracticeQuestion`/`PracticeGroup` ở `practice-types.ts` cùng hình
 * dạng — structural typing, không cần import).
 *
 * KHÔNG có `correct_answer`, KHÔNG có `explanation`, KHÔNG có `transcript`
 * (NEVER #1). Thêm chúng vào đây là đang đi sai đường.
 */

export type ClientQuestion = {
  id: string
  group_id: string
  part: number
  question_no: number
  question_text: string | null
  option_a: string | null
  option_b: string | null
  option_c: string | null
  /** `null` với Part 2 — chỉ có A/B/C (§3). */
  option_d: string | null
}

export type ClientGroup = {
  id: string
  part: number
  order_index: number
  /**
   * `image_path`, KHÔNG phải `image_url`: đây là đường dẫn TƯƠNG ĐỐI kèm token
   * signed. Phải ghép với base URL qua `mediaUrl()` trước khi đưa vào `<img src>`.
   */
  image_path: string | null
  passages: string[]
}
