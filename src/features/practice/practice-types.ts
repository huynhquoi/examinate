/**
 * Hình dạng payload của 4 Edge Function luyện tập (phase 02: `practice-join`,
 * `practice-hub`, `practice-start`, `practice-submit`).
 *
 * Khai lại ĐỘC LẬP với `_shared/*` của Edge Function — những file đó là Deno và
 * import `npm:@supabase/supabase-js@2`, kéo vào bundle Vite là vỡ (cùng lý do
 * `exam-types.ts`). Hợp đồng được cưỡng chế bằng `verify:practice-fn` chạy trên
 * đường dây thật, không bằng type dùng chung.
 *
 * NGOẠI LỆ: `PracticeResult.groups`/`questions` DÙNG LẠI `ReviewGroup`/`ReviewQuestion`
 * từ `src/features/result/result-types.ts`. Đã đối chiếu field-by-field với payload
 * thật của `practice-submit` (supabase/functions/practice-submit/index.ts) — khớp
 * hoàn toàn — nên khai lại ở đây chỉ là trùng lặp không cần thiết.
 */
import type { ReviewGroup, ReviewQuestion } from '@/features/result/result-types'
import type { PracticeAttemptRow } from './practice-history-types'

// Re-export tiện cho nơi gọi — `PracticeAttemptRow` là type thuần (P3 tạo,
// `practice-history-types.ts`), không kéo runtime nào theo (CLAUDE.md §7).
export type { PracticeAttemptRow }

/** Tag gắn trên đề (TOEIC, ETS 2020…2026 — phase 02, GV quản lý ở trang sửa đề). */
export type PracticeTag = {
  id: string
  name: string
}

export type PracticeExamCard = {
  id: string
  title: string
  tags: PracticeTag[]
  /** Distinct part có câu trong đề, đã sort tăng dần. */
  parts: number[]
  hasListening: boolean
  /** Tổng số câu của đề (không phải của một part). */
  questionCount: number
}

/**
 * `practice-hub` (phase 02, contract mới) — MỘT trang (`pageSize` cố định 20), lọc
 * tag + tìm ở server (`practice_hub_page`). `tags` là danh sách TOÀN BỘ tag hệ thống
 * (cho thanh lọc), KHÔNG phải tag của riêng trang hiện tại.
 */
export type PracticeHub = {
  studentName: string
  tags: PracticeTag[]
  exams: PracticeExamCard[]
  page: number
  pageSize: number
  total: number
}

/** Cùng hình dạng `ClientQuestion` (`src/features/exam/exam-types.ts`) — để dùng lại
 * `QuestionGroup`/`AnswerOptions` nguyên vẹn (structural typing, không cần import). */
export type PracticeQuestion = {
  id: string
  group_id: string
  part: number
  question_no: number
  question_text: string | null
  option_a: string | null
  option_b: string | null
  option_c: string | null
  option_d: string | null
}

/** Cùng `ClientGroup` + `audio_duration_seconds` (`practice-start` không lược field
 * đó). Superset của `ClientGroup` — vẫn gán được cho prop `group: ClientGroup`. */
export type PracticeGroup = {
  id: string
  part: number
  order_index: number
  image_path: string | null
  passages: string[]
  audio_duration_seconds: number | null
}

export type PracticeAudioSegment = {
  groupId: string
  part: number
  orderIndex: number
  path: string
  durationSeconds: number
}

export type PracticeSession = {
  practiceAttemptId: string
  exam: { id: string; title: string; duration_listening: number; duration_reading: number }
  groups: PracticeGroup[]
  questions: PracticeQuestion[]
  audioSegments: PracticeAudioSegment[]
  /**
   * Trần thời gian server đã ghi (phase 03) — thay hẳn `selfTimerSeconds` cũ: full
   * test giờ CŨNG có giá trị (luôn `7200`, không còn `null`), part vẫn là HS tự
   * chọn (`null` = không giới hạn). Đọc THẲNG từ DB (`practice_attempts.self_timer_seconds`),
   * không phải echo lại input client.
   */
  timeLimitSeconds: number | null
  startedAt: string
  /**
   * Số giây từ `startedAt` tới lúc server trả response, tính bằng đồng hồ SERVER —
   * client không tự trừ `startedAt` bằng `Date.now()` (lệch giờ máy HS là lệch luôn
   * đồng hồ full test). `0` với lượt vừa tạo; lượt full dở > 7200s đã bị server bỏ.
   */
  elapsedSeconds: number
}

export type PracticeScore = {
  rawCorrect: number | null
  rawTotal: number | null
  scaledListening: number | null
  scaledReading: number | null
  total: number | null
}

export type PracticeResult = {
  scope: 'full' | 'part'
  /** 1 hoặc nhiều part, đã chuẩn hoá (sắp tăng, bỏ trùng). `null` khi scope='full'. */
  parts: number[] | null
  score: PracticeScore
  submittedAt: string | null
  /** Thời gian HS báo lúc nộp, server đã kẹp (phase 03). `null` cho lượt cũ trước
   *  migration `20260926090000` không backfill được (không có `submitted_at`). */
  durationSeconds: number | null
  startedAt: string
  groups: ReviewGroup[]
  questions: ReviewQuestion[]
}

/** Payload `action: 'list'` của `practice-history` (phase 04) — xem `practice-history-api.ts`. */
export type PracticeHistoryList = {
  attempts: PracticeAttemptRow[]
}
