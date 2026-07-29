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
 * review (CLAUDE.md §8), và trang review là đường đi khác (phase 09).
 */
const SAFE_GROUP_COLUMNS = 'id, part, order_index, image_url, passages'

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
}

export type ClientExam = {
  id: string
  title: string
  duration_listening: number
  duration_reading: number
}

export type AudioPart = {
  part: number
  audio_url: string
  duration_seconds: number
}

export type ExamForClient = {
  exam: ClientExam
  groups: ClientGroup[]
  questions: ClientQuestion[]
  audioParts: AudioPart[]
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
  const [examRes, groupsRes, questionsRes, audioRes] = await Promise.all([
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
    supabase
      .from('exam_audio_parts')
      .select('part, audio_url, duration_seconds')
      .eq('exam_id', examId)
      .order('part'),
  ])

  for (const [what, res] of [
    ['exam', examRes],
    ['question_groups', groupsRes],
    ['questions', questionsRes],
    ['exam_audio_parts', audioRes],
  ] as const) {
    if (res.error) throw new Error(`Đọc ${what} thất bại: ${res.error.message}`)
  }

  return {
    exam: examRes.data as ClientExam,
    groups: (groupsRes.data ?? []) as ClientGroup[],
    questions: (questionsRes.data ?? []) as ClientQuestion[],
    audioParts: (audioRes.data ?? []) as AudioPart[],
  }
}

/**
 * Lưới an toàn cuối: quét payload xem có chuỗi cấm nào lọt không.
 *
 * Chi phí gần bằng 0 so với một round-trip DB, và nó bắt được cả trường hợp đáp
 * án lọt vào qua đường không ai ngờ (ví dụ một cột mới tên `answer_key`). Thà
 * học sinh thấy lỗi 500 còn hơn thấy đáp án.
 */
const FORBIDDEN_KEYS = ['correct_answer', 'explanation', 'transcript', 'answer_key']

export function assertNoSecretsInPayload(payload: unknown): void {
  const json = JSON.stringify(payload)
  const found = FORBIDDEN_KEYS.filter((k) => json.includes(`"${k}"`))
  if (found.length > 0) {
    throw new Error(
      `PAYLOAD CHỨA KHOÁ BÍ MẬT: ${found.join(', ')}. ` +
        'Đây là lỗi lập trình, không phải lỗi dữ liệu — xem NEVER #1 và exam-payload.ts.',
    )
  }
}
