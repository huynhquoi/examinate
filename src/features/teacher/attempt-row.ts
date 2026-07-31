/**
 * Hình dạng một hàng `exam_attempts` mà trang GV đọc. CHỈ TYPE, KHÔNG import gì.
 *
 * Vì sao tách khỏi `use-attempts.ts`: `export-results-csv.ts` là hàm thuần và có suite
 * chạy bằng `tsx` từ Node (`verify:results-csv`). Suite đó cần type này, nhưng
 * `use-attempts.ts` import `@/lib/supabase-client` — alias `@` không có trong tsconfig
 * của `scripts/`, và chính module đó ném lỗi lúc import nếu thiếu biến môi trường Vite.
 *
 * Một file chỉ có type thì cả hai bên dùng được mà không kéo theo gì.
 */
export type AttemptRow = {
  id: string
  token: string
  status: string
  expires_at: string
  listening_started_at: string | null
  reading_started_at: string | null
  submitted_at: string | null
  raw_listening: number | null
  raw_reading: number | null
  total_score: number | null
  scaled_listening: number | null
  scaled_reading: number | null
  /** Khác NULL = học sinh thấy được đáp án (§8). */
  review_unlocked_at: string | null
  student: {
    id: string
    full_name: string
    student_code: string | null
    class_label: string | null
  } | null
}
