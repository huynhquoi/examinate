/**
 * Hằng số TOEIC — CLAUDE.md §3.
 *
 * BẤT BIẾN. Đây là nguồn sự thật duy nhất cho mọi luật validate; đừng lặp lại
 * các con số này ở chỗ khác. Chúng cũng đã được mã hoá thành CHECK constraint ở
 * DB (migration 20260728120000) — hai lớp, cùng một bảng gốc.
 */

export type PartNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7

export type PartSpec = {
  from: number
  to: number
  count: number
  /** Số options. Part 2 chỉ có 3 (A/B/C). */
  options: 3 | 4
  /** Số group kỳ vọng. `null` = thay đổi (Part 7), chỉ kiểm tổng số câu. */
  groups: number | null
  /** Số câu mỗi group. `null` = thay đổi (Part 7). */
  perGroup: number | null
  /**
   * Group của part này BẮT BUỘC có audio — và chỉ part có `needsAudio` mới được
   * PHÉP có audio. Hai chiều, vì vị trí audio quyết định timeline Listening (§6):
   * một file audio nằm ở group Reading làm sai `attempt_deadlines`.
   */
  needsAudio: boolean
  /**
   * Group của part này BẮT BUỘC có ảnh. Chỉ Part 1 — nội dung câu hỏi NẰM trong ảnh.
   *
   * KHÔNG có chiều ngược lại: ảnh được phép ở MỌI part. Part 3/4 mấy câu cuối có
   * graphic ("Look at the graphic"), Part 6/7 mà layout email/form/bảng biểu mang
   * nghĩa thì crop ảnh là cách nhập đúng — OCR ra text là mất nghĩa (§5).
   */
  needsImage: boolean
}

export const PART_SPEC: Record<PartNumber, PartSpec> = {
  1: { from: 1,   to: 6,   count: 6,  options: 4, groups: 6,    perGroup: 1,    needsAudio: true,  needsImage: true  },
  2: { from: 7,   to: 31,  count: 25, options: 3, groups: 25,   perGroup: 1,    needsAudio: true,  needsImage: false },
  3: { from: 32,  to: 70,  count: 39, options: 4, groups: 13,   perGroup: 3,    needsAudio: true,  needsImage: false },
  4: { from: 71,  to: 100, count: 30, options: 4, groups: 10,   perGroup: 3,    needsAudio: true,  needsImage: false },
  5: { from: 101, to: 130, count: 30, options: 4, groups: 30,   perGroup: 1,    needsAudio: false, needsImage: false },
  6: { from: 131, to: 146, count: 16, options: 4, groups: 4,    perGroup: 4,    needsAudio: false, needsImage: false },
  7: { from: 147, to: 200, count: 54, options: 4, groups: null, perGroup: null, needsAudio: false, needsImage: false },
}

export const PART_NUMBERS: PartNumber[] = [1, 2, 3, 4, 5, 6, 7]

export const TOTAL_QUESTIONS = 200
export const LISTENING_PARTS: PartNumber[] = [1, 2, 3, 4]
export const READING_PARTS: PartNumber[] = [5, 6, 7]

/** Câu 1–100 là Listening, 101–200 là Reading. Dùng khi chấm điểm. */
export const LAST_LISTENING_QUESTION_NO = 100

export const DURATION_LISTENING_SECONDS = 2700 // 45 phút
export const DURATION_READING_SECONDS = 4500 // 75 phút

/**
 * Thời lượng full test hiện trên trang đề (phase 02, Key Insight #9) —
 * `DURATION_LISTENING_SECONDS + DURATION_READING_SECONDS` = 120 phút. Hằng riêng
 * (không tính lại tại chỗ hiển thị) vì phase 03 dùng lại cho đồng hồ full test.
 */
export const FULL_TEST_SECONDS = DURATION_LISTENING_SECONDS + DURATION_READING_SECONDS

/**
 * Part nào chứa số câu này. `null` nếu ngoài 1–200.
 *
 * Quan hệ số câu → part là hàm xác định, nên KHÔNG bao giờ tin cột `part` do
 * người nhập khai mà không đối chiếu qua đây.
 */
export function partForQuestionNo(questionNo: number): PartNumber | null {
  for (const part of PART_NUMBERS) {
    const spec = PART_SPEC[part]
    if (questionNo >= spec.from && questionNo <= spec.to) return part
  }
  return null
}

/** Đáp án hợp lệ của một part. Part 2 không có D. */
export function validAnswersForPart(part: PartNumber): readonly string[] {
  return PART_SPEC[part].options === 3 ? ['A', 'B', 'C'] : ['A', 'B', 'C', 'D']
}

export function isPartNumber(value: unknown): value is PartNumber {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 7
}
