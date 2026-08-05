/**
 * Hình dạng payload mà `start-attempt` trả về.
 *
 * Cố ý KHÔNG import type từ `supabase/functions/_shared/*`: những file đó là Deno
 * và import `npm:@supabase/supabase-js@2`, kéo vào bundle Vite là vỡ. Hai bên
 * khai lại độc lập, và `verify-no-answer-leak` cùng `verify-listening-payload`
 * kiểm hình dạng thật trên đường dây — hợp đồng được cưỡng chế bằng test, không
 * bằng type dùng chung.
 *
 * KHÔNG có `correct_answer`, KHÔNG có `explanation`, KHÔNG có `transcript`
 * (NEVER #1). Thêm chúng vào đây là đang đi sai đường.
 */
import type { AnswerMap } from './answer-storage'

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

/**
 * Một đoạn audio trong dòng Listening. MỘT FILE MỖI GROUP (§6).
 *
 * Server gửi mảng này Ở MỌI PHASE, kể cả `not_started`: màn hình Bắt đầu phải preload
 * được đoạn đầu trước khi đồng hồ chạy. Nó chỉ chứa đường dẫn + độ dài + `groupId` —
 * không câu hỏi, không đáp án — nên gửi sớm không lộ gì.
 */
export type AudioSegment = {
  /** `question_groups.id` — để biết hiện nhóm câu nào. */
  groupId: string
  part: number
  orderIndex: number
  /** Tương đối kèm token, như `image_path`. */
  path: string
  durationSeconds: number
}

export type ExamTiming = {
  /** Đồng hồ server lúc tạo payload — dùng để hiệu chỉnh lệch giờ máy học sinh. */
  serverNow: string
  listeningDeadline: string | null
  readingDeadline: string | null
  secondsRemaining: number
  /** Giây thứ mấy trong dòng audio 45 phút. Đã TRỪ `stallCreditSeconds`. */
  listeningOffsetSeconds: number | null
  /**
   * Tổng thời gian audio đã bị đứng vì mạng, đã tính vào `listeningOffsetSeconds`.
   * Client dùng để tự chỉnh offset khi credit tăng giữa phiên (§6).
   */
  stallCreditSeconds: number
}

/** Học sinh đang ở đâu. Khớp `AttemptPhase` của `_shared/attempt-state.ts`. */
export type ExamPhase = 'not_started' | 'listening' | 'reading' | 'time_up' | 'submitted'

export type AttemptScore = {
  rawListening: number | null
  rawReading: number | null
  scaledListening: number | null
  scaledReading: number | null
  total: number | null
}

/** Đang thi — có đề. */
export type ExamSession = {
  phase: Exclude<ExamPhase, 'submitted'>
  attemptId: string
  exam: { id: string; title: string; duration_listening: number; duration_reading: number }
  groups: ClientGroup[]
  questions: ClientQuestion[]
  audioSegments: AudioSegment[]
  /**
   * Phần mở đầu, phát TRƯỚC khi đồng hồ chạy. Ngoài timeline — xem
   * `session-payload.ts`. `null` = chưa upload → bỏ qua bước đó.
   *
   * `*_path` chứ không phải `*_url`: đường dẫn tương đối kèm token, ghép base
   * bằng `mediaUrl()`.
   */
  intro?: { volumePath: string | null; directionsPath: string | null }
  timing: ExamTiming
  savedAnswers: AnswerMap
}

/** Đã nộp — CHỈ có điểm, không có đề (§8). */
export type SubmittedResult = {
  phase: 'submitted'
  score: AttemptScore
}

export type StartAttemptResult = ExamSession | SubmittedResult

export const isSubmitted = (r: StartAttemptResult): r is SubmittedResult =>
  r.phase === 'submitted'
