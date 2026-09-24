/**
 * Kiểu dữ liệu trang SỬA ĐỀ. FILE LÁ — không import gì.
 *
 * ─── VÌ SAO TÁCH KHỎI `exam-types.ts` CỦA TRANG LUYỆN TẬP ──────────────────
 *
 * Trang luyện tập KHÔNG được có `correct_answer` trong type — đó là lớp phòng thủ
 * cuối ở phía client cho NEVER #1: một `select` lỡ tay hay một payload đổi hình dạng
 * sẽ hiện thành lỗi typecheck thay vì hiện lên màn hình học sinh.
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
   * `_path`, KHÔNG phải `_url` — CÙNG quy ước với `exam-types.ts` của trang luyện
   * tập, và cái tên chính là guard.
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
  /** GV đánh dấu `[từ]` tay (phase 04) — chỉ có nghĩa ở Part 1–4. `null` = chưa
   *  đánh dấu, hệ thống tự đục cố định theo group id. */
  dictation_template: string | null
  questions: EditableQuestion[]
}

export type EditableExam = {
  id: string
  title: string
  /** GV ẩn đề khỏi học viên. Sửa được mọi lúc — không còn khoá theo trạng thái đề. */
  is_disabled: boolean
  duration_listening: number
  duration_reading: number
}

export type ExamEditPayload = {
  exam: EditableExam
  groups: EditableGroup[]
}

export type SaveGroupResult = {
  ok: true
}

export type MediaUpload = { name: string; path: string; token: string }
