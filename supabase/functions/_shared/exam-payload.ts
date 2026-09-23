/**
 * Lấy đề để gửi về client — CỔNG DUY NHẤT. CLAUDE.md NEVER #1.
 *
 * ─── VÌ SAO LÀ HÀM, KHÔNG PHẢI HẰNG SỐ DANH SÁCH CỘT ───────────────────────
 *
 * Bản thiết kế ban đầu định export `SAFE_QUESTION_COLUMNS` rồi trông vào việc
 * mọi người dùng nó. Nhưng một hằng số thì CÓ THỂ BỊ BỎ QUA — ai đó ở phiên sau
 * viết `select('*')` là xong, và không gì báo động.
 *
 * Ở đây `fetchExamForClient` là cửa duy nhất: nó không nhận tham số danh sách
 * cột, nên không có cách nào yêu cầu nó trả `correct_answer`. Muốn lộ đáp án thì
 * phải sửa chính file này — một hành động cố ý, thấy được trong diff.
 *
 * RLS KHÔNG cứu được ở đây: Edge Function chạy bằng `service_role`, nó bypass
 * RLS và đọc được cả `correct_answer` lẫn `explanation`. Bảng deny-all chỉ chặn
 * client trực tiếp. Lớp phòng thủ tại đây là danh sách cột tường minh, không gì khác.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

/**
 * Cột được phép gửi về client TRONG LÚC THI.
 *
 * KHÔNG có `correct_answer`, KHÔNG có `explanation`.
 * KHÔNG dùng `select('*')` — thêm một cột bí mật vào bảng sau này là rò rỉ âm thầm.
 */
const SAFE_QUESTION_COLUMNS =
  'id, group_id, part, question_no, question_text, option_a, option_b, option_c, option_d'

/**
 * Cột của group được phép gửi. KHÔNG có `transcript` — nó chỉ lộ khi GV mở
 * review (CLAUDE.md §8), qua `fetchExamForReview` bên dưới.
 */
const SAFE_GROUP_COLUMNS =
  'id, part, order_index, image_url, passages, audio_url, audio_duration_seconds'

/**
 * ════════════════════════════════════════════════════════════════════════════
 * CỘT CỦA TRANG XEM LẠI — LỐI RA DUY NHẤT CỦA `correct_answer`
 * ════════════════════════════════════════════════════════════════════════════
 *
 * Hai danh sách đặt CẠNH NHAU trong cùng một file là có chủ đích: đây thành file
 * duy nhất trong dự án nơi `correct_answer` xuất hiện trên đường đi ra client, nên
 * mọi diff chạm tới bí mật đều hiện ở một chỗ người ta biết mà soi.
 *
 * `fetchExamForReview` CHỈ được gọi sau khi caller đã kiểm `review_unlocked_at`
 * KHÁC NULL. Nó không tự kiểm — nó không có attempt để mà kiểm. Điều kiện đó thuộc
 * `get-result`, và `verify:get-result` là thứ cưỡng chế nó.
 *
 * `status = 'submitted'` MỘT MÌNH KHÔNG ĐỦ (CLAUDE.md §8): em nộp sớm sẽ có đáp án
 * đầy đủ trong tay khi lớp còn đang thi.
 */
const REVIEW_QUESTION_COLUMNS =
  'id, group_id, part, question_no, question_text, ' +
  'option_a, option_b, option_c, option_d, correct_answer, explanation'

const REVIEW_GROUP_COLUMNS =
  'id, part, order_index, image_url, passages, transcript, audio_url, audio_duration_seconds'

export type ClientQuestion = {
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

export type ClientGroup = {
  id: string
  part: number
  order_index: number
  image_url: string | null
  passages: string[]
  /**
   * Audio của group này. Một file mỗi group Listening (§6, migration 20260731160000).
   * `null` với Part 5–7.
   */
  audio_url: string | null
  audio_duration_seconds: number | null
}

export type ClientExam = {
  id: string
  title: string
  duration_listening: number
  duration_reading: number
}

export type ExamForClient = {
  exam: ClientExam
  groups: ClientGroup[]
  questions: ClientQuestion[]
}

/**
 * Đọc đề bằng service_role, CHỈ các cột an toàn.
 *
 * Không nhận tham số cột — đó là chủ đích, xem ghi chú đầu file.
 */
export async function fetchExamForClient(
  supabase: SupabaseClient,
  examId: string,
): Promise<ExamForClient> {
  const [examRes, groupsRes, questionsRes] = await Promise.all([
    supabase
      .from('exams')
      .select('id, title, duration_listening, duration_reading')
      .eq('id', examId)
      .single(),
    supabase
      .from('question_groups')
      .select(SAFE_GROUP_COLUMNS)
      .eq('exam_id', examId)
      .order('part')
      .order('order_index'),
    supabase
      .from('questions')
      .select(SAFE_QUESTION_COLUMNS)
      .eq('exam_id', examId)
      .order('question_no'),
  ])

  for (const [what, res] of [
    ['exam', examRes],
    ['question_groups', groupsRes],
    ['questions', questionsRes],
  ] as const) {
    if (res.error) throw new Error(`Đọc ${what} thất bại: ${res.error.message}`)
  }

  return {
    exam: examRes.data as ClientExam,
    groups: (groupsRes.data ?? []) as ClientGroup[],
    questions: (questionsRes.data ?? []) as ClientQuestion[],
  }
}

export type ReviewQuestion = ClientQuestion & {
  correct_answer: string
  explanation: string | null
}

export type ReviewGroup = ClientGroup & {
  transcript: string | null
}

export type ExamForReview = {
  groups: ReviewGroup[]
  questions: ReviewQuestion[]
}

/**
 * Đọc đề KÈM đáp án, giải thích và transcript — cho trang xem lại.
 *
 * HAI CALLER, HAI GATE KHÁC NHAU:
 *
 *   · `get-result` (§8): CHỈ gọi khi `review_unlocked_at` KHÁC NULL. Xem khối
 *     comment ở `REVIEW_QUESTION_COLUMNS`.
 *   · `practice-submit` (phase 02): CHỈ gọi khi đề có `is_disabled = false`
 *     VÀ `submitted_at` của lượt luyện đã đóng dấu TRONG lời gọi đó, rồi lọc kết
 *     quả theo `scope`/`part` bằng `filterToParts` trước khi trả về — KHÔNG bao
 *     giờ trả nguyên cả đề cho một lượt luyện một phần.
 *
 * Hàm này không tự kiểm gate nào cả — nó không có attempt để mà kiểm. Cả hai điều
 * kiện trên thuộc về caller, và mỗi caller có test riêng cưỡng chế nó
 * (`verify:get-result`, `verify:practice-fn`).
 *
 * Hàm riêng chứ không phải một cờ `includeSecrets` trên `fetchExamForClient`: một
 * tham số boolean là thứ có thể truyền sai, và chỗ truyền sai đó nằm rải rác ở
 * caller. Hai hàm thì không có cách nào "lỡ" gọi hàm sai — tên nó nói rõ nó làm gì.
 */
export async function fetchExamForReview(
  supabase: SupabaseClient,
  examId: string,
): Promise<ExamForReview> {
  const [groupsRes, questionsRes] = await Promise.all([
    supabase
      .from('question_groups')
      .select(REVIEW_GROUP_COLUMNS)
      .eq('exam_id', examId)
      .order('part')
      .order('order_index'),
    supabase
      .from('questions')
      .select(REVIEW_QUESTION_COLUMNS)
      .eq('exam_id', examId)
      .order('question_no'),
  ])

  for (const [what, res] of [
    ['question_groups (review)', groupsRes],
    ['questions (review)', questionsRes],
  ] as const) {
    if (res.error) throw new Error(`Đọc ${what} thất bại: ${res.error.message}`)
  }

  return {
    groups: (groupsRes.data ?? []) as ReviewGroup[],
    questions: (questionsRes.data ?? []) as unknown as ReviewQuestion[],
  }
}
