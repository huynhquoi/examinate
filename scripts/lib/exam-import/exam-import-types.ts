/**
 * Kiểu dữ liệu dùng chung cho luồng nhập đề.
 *
 * Mọi hàng đều mang `excelRow` — số dòng GỐC trong file Excel. Đây là điều kiện
 * để báo lỗi cho GV sửa được: "dòng 47 sai" hữu dụng, "record thứ 46 sai" thì
 * không, và id nội bộ thì vô nghĩa với người đang mở Excel.
 */

/** Một hàng ở sheet `Groups`. */
export type GroupRow = {
  excelRow: number
  groupKey: string
  part: number | null
  order: number | null
  audioFile: string | null
  imageFile: string | null
  /**
   * passage_1..3 dạng THÔ, giữ nguyên ô rỗng thành `null`.
   *
   * Cố ý không gộp ở parser: validator cần thấy khoảng trống để bắt lỗi
   * "passage_2 rỗng nhưng passage_3 có nội dung" — gần như luôn là nhập sai ô.
   * Việc gộp thành mảng đặc là của bước dựng payload.
   */
  passageCells: (string | null)[]
  transcript: string | null
}

/** Một hàng ở sheet `Questions`. */
export type QuestionRow = {
  excelRow: number
  groupKey: string
  questionNo: number | null
  questionText: string | null
  optA: string | null
  optB: string | null
  optC: string | null
  optD: string | null
  answer: string | null
  /** Đáp án nhập lần 2, độc lập. Đối chiếu với `answer` để bắt lỗi đánh máy. */
  answerCheck: string | null
  explanation: string | null
}

export type ParsedWorkbook = {
  groups: GroupRow[]
  questions: QuestionRow[]
}

export type SheetName = 'Groups' | 'Questions' | '(tổng thể)'

export type ValidationIssue = {
  sheet: SheetName
  /** Số dòng Excel. `null` khi lỗi ở mức toàn bộ đề (ví dụ thiếu cả một part). */
  row: number | null
  message: string
}

/** Payload gửi cho hàm plpgsql `import_exam`. Khớp 1-1 với schema DB. */
export type ExamImportPayload = {
  title: string
  duration_listening: number
  duration_reading: number
  groups: {
    group_key: string
    part: number
    order_index: number
    image_url: string | null
    passages: string[]
    transcript: string | null
    /**
     * Audio của group. MỘT FILE MỖI GROUP Listening (§6, migration 20260731160000):
     * Part 1/2 mỗi group 1 câu nên là một-file-một-câu; Part 3/4 mỗi group 3 câu nên
     * là một-file-một-đoạn-hội-thoại. `null` với Part 5–7.
     */
    audio_url: string | null
    /** Bắt buộc khi có `audio_url` — thiếu nó thì không resume được. */
    audio_duration_seconds: number | null
  }[]
  questions: {
    group_key: string
    question_no: number
    part: number
    question_text: string | null
    option_a: string | null
    option_b: string | null
    option_c: string | null
    option_d: string | null
    correct_answer: string
    explanation: string | null
  }[]
}
