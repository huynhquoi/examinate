/**
 * Kiểu dữ liệu trang SỬA ĐỀ. FILE LÁ — không import gì.
 *
 * ─── VÌ SAO TÁCH KHỎI `exam-types.ts` CỦA TRANG THI ────────────────────────
 *
 * Trang thi KHÔNG được có `correct_answer` trong type — đó là lớp phòng thủ cuối
 * ở phía client cho NEVER #1: một `select` lỡ tay hay một payload đổi hình dạng sẽ
 * hiện thành lỗi typecheck thay vì hiện lên màn hình học sinh.
 *
 * Trang này thì NGƯỢC LẠI — nó tồn tại để sửa đáp án. Trộn hai bộ type vào một file
 * là mở đường cho một `import` nhầm chỗ, và cái nhầm đó không có gì báo động.
 *
 * Khớp 1-1 với payload `edit-exam?action=read`.
 */

export type EditableQuestion = {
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
}

export type EditableGroup = {
  id: string
  part: number
  order_index: number
  /** Đường dẫn TRONG BUCKET — thứ ghi vào DB. */
  audio_url: string | null
  audio_duration_seconds: number | null
  image_url: string | null
  /**
   * `_path`, KHÔNG phải `_url` — CÙNG quy ước với `exam-types.ts` của trang thi, và
   * cái tên chính là guard.
   *
   * `signMediaPaths` cố ý trả đường dẫn TƯƠNG ĐỐI kèm token (`/storage/v1/...`), vì
   * `SUPABASE_URL` mà Edge Function nhận ở local là hostname nội bộ Docker. Nhét thẳng
   * vào `<img src>` thì trình duyệt ghép với origin của TRANG (`localhost:5173`) → 404,
   * ảnh vỡ và audio 0:00. Phải qua `mediaUrl()`.
   *
   * Không bao giờ gửi ngược lên server — đường dẫn trong bucket là `audio_url`/`image_url`.
   */
  audio_path: string | null
  image_path: string | null
  passages: string[]
  transcript: string | null
  questions: EditableQuestion[]
}

export type EditableExam = {
  id: string
  title: string
  is_published: boolean
  duration_listening: number
  duration_reading: number
}

/**
 * Số liệu attempt — để trang biết có nên cảnh báo không.
 *
 * `review_unlocked` là con số quan trọng nhất: > 0 nghĩa là học sinh ĐÃ xem đáp án
 * cũ, nên sửa đáp án xong thì thứ các em chép về là sai. Code không cứu được chuyện
 * đó, chỉ báo được.
 */
export type AttemptCounts = {
  total: number
  submitted: number
  in_progress: number
  review_unlocked: number
}

export type ExamEditPayload = {
  exam: EditableExam
  groups: EditableGroup[]
  attempts: AttemptCounts
}

export type SaveGroupResult = {
  ok: true
  /** Có câu nào đổi `correct_answer` không — để hỏi GV có muốn chấm lại. */
  answers_changed: boolean
  submitted_count: number
}

export type RegradeResult = {
  ok: true
  regraded: number
  changed: number
  /** Bài bị BỎ QUA vì bảng quy đổi thiếu dòng cho raw đó. > 0 là dấu hiệu cần nạp lại bảng. */
  skipped: number
}

export type MediaUpload = { name: string; path: string; token: string }
