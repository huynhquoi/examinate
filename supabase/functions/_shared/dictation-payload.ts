/**
 * Cổng đọc THỨ BA cho transcript Listening (Part 1-4) — luyện nghe điền từ
 * (dictation), phase 02.
 * CLAUDE.md §2 NEVER #1 · §4 (`question_groups.transcript`) · §8.
 *
 * ─── VÌ SAO KHÔNG DÙNG `fetchExamForClient`/`fetchExamForReview` (`exam-payload.ts`) ──
 *
 * `fetchExamForClient` không hề `select` cột `transcript` (`SAFE_GROUP_COLUMNS`) —
 * dùng nó thì không có gì để trả. `fetchExamForReview` CÓ transcript, nhưng kéo
 * theo `correct_answer`/`explanation` của cả 200 câu (nó đọc cả bảng `questions`),
 * và gate của nó (`review_unlocked_at` / `submitted_at`) sai ngữ nghĩa ở đây — luyện
 * nghe không có lượt nào để nộp, không có attempt nào để mà khoá. Đường đúng là
 * một cổng đọc thứ ba, HẸP HƠN CẢ HAI: chỉ `question_groups`, không bao giờ chạm
 * `questions`.
 *
 * ─── VÌ SAO GATE (`is_disabled`) VÀ ĐỌC (`question_groups`) GỘP MỘT HÀM ────
 *
 * Khác `practice-start` (nó nhờ RPC `practice_start_attempt` kiểm hộ cờ này), ở
 * đây không có RPC nào để nhờ — hàm này không tạo attempt, không ghi gì cả. Nếu
 * tách "kiểm cờ" khỏi "đọc transcript" thành hai bước riêng ở `index.ts`, sẽ luôn
 * tồn tại một đường gọi đọc-mà-không-kiểm (quên gọi bước kiểm ở một call site nào
 * đó sau này). Gộp vào MỘT hàm, trả `null` khi đề không mở luyện tập, là cách duy
 * nhất làm điều "đọc mà không kiểm" KHÔNG BIỂU DIỄN ĐƯỢC bằng type.
 *
 * ─── VÌ SAO KHÔNG GỌI `assertNoSecretsInPayload` (`_shared/assert-no-secrets.ts`) ──
 *
 * `FORBIDDEN_KEYS` của hàm đó CHỨA CHÍNH `'transcript'` — gọi nó ở đây sẽ NÉM NGAY
 * cho MỌI request thành công, biến toàn bộ `dictation-start` thành 500. Đây không
 * phải thiếu sót: lưới đó được dựng để bảo vệ payload có nguồn gốc từ bảng
 * `questions` (nơi `correct_answer`/`explanation` sống). File NÀY không có một
 * dòng `.from('questions')` nào — không đọc bảng đó thì không có `correct_answer`
 * hay `explanation` nào tồn tại để mà lộ. Lưới runtime thay thế là
 * `assertPayloadKeysSubset` bên dưới: một ALLOWLIST (chỉ những khoá được liệt kê
 * mới lọt), ngược hẳn BLACKLIST của `assertNoSecretsInPayload` (mọi khoá trừ những
 * cái bị cấm đều lọt) — allowlist là lưới đúng cho một payload có shape cố định,
 * hẹp, ít trường.
 *
 * Phiên sau đọc code thấy "thiếu `assertNoSecretsInPayload`" và muốn thêm vào để
 * "cho chắc": ĐỪNG — xem đoạn trên trước khi sửa.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

/** Part được phép luyện nghe điền từ — mọi part Listening (1-4). Ngoài phạm vi:
 *  Part 6/7 (bài đọc, không phải audio, không có transcript nghe để đục). Part
 *  1/2 câu ngắn thì thuật toán tự cho ít ô hơn (bước 4 ở `blank-transcript.ts`),
 *  không cần loại hẳn part đó ra. */
export const DICTATION_PARTS = [1, 2, 3, 4]

/** Cột tường minh, không `select('*')` — thêm cột bí mật vào bảng sau này là rò
 *  rỉ âm thầm, cùng nguyên tắc `exam-payload.ts`. `image_url` cần cho Part 1 (mô
 *  tả bức ảnh — không có ảnh thì không biết đang mô tả cái gì) và các group khác
 *  có graphic (Part 3/4 "Look at the graphic", theo CLAUDE.md §3: ảnh được phép
 *  ở MỌI part). `image_url` KHÔNG phải cột bí mật — cùng nhóm với `audio_url`,
 *  đã lộ công khai ở `fetchExamForClient`/`practice-start` từ trước. */
const DICTATION_GROUP_COLUMNS =
  'id, part, order_index, transcript, dictation_template, image_url, audio_url, audio_duration_seconds'

export type DictationGroupRow = {
  id: string
  part: number
  order_index: number
  transcript: string
  /** GV danh dau [tu] tay (phase 04) — dung cung transcript de tinh markedText/
   *  blankSource o dictation-start/index.ts, KHONG lo thang ra payload. */
  dictation_template: string | null
  image_url: string | null
  audio_url: string | null
  audio_duration_seconds: number | null
}

/**
 * `null` = đề không tồn tại HOẶC GV đã ẩn (`is_disabled = true`) — HAI lý do gộp
 * làm MỘT, cùng chủ đích `PRACTICE_ERRORS.PRACTICE_CLOSED`: phân biệt hai cái đó
 * là cho người dò `examId` biết họ đang dò đúng hướng (cùng nguyên tắc
 * `rejectToken()`/`rejectIdentity()`).
 *
 * Mảng RỖNG là câu trả lời HỢP LỆ, không phải tín hiệu lỗi: đề chỉ có Part 5–7,
 * hoặc GV chưa nhập transcript nào, vẫn trả `[]` — caller trả HTTP 200.
 */
export async function fetchDictationGroupsIfEnabled(
  supabase: SupabaseClient,
  examId: string,
): Promise<DictationGroupRow[] | null> {
  // Bước 1: đề phải tồn tại VÀ đang HIỆN (`is_disabled = false`). Không đọc tiếp nếu không.
  const { data: examRow, error: examError } = await supabase
    .from('exams')
    .select('id')
    .eq('id', examId)
    .eq('is_disabled', false)
    .maybeSingle()
  if (examError) throw new Error(`Đọc exams thất bại: ${examError.message}`)
  if (!examRow) return null

  // Bước 2: CHỈ group Listening (Part 1-4, DICTATION_PARTS) có transcript đã
  // nhập. Tuyệt đối không có chữ
  // `questions` ở file này ngoài phần comment.
  const { data, error } = await supabase
    .from('question_groups')
    .select(DICTATION_GROUP_COLUMNS)
    .eq('exam_id', examId)
    .in('part', DICTATION_PARTS)
    .not('transcript', 'is', null)
    .order('part')
    .order('order_index')
  if (error) throw new Error(`Đọc question_groups thất bại: ${error.message}`)

  return (data ?? []) as DictationGroupRow[]
}

/**
 * [Red Team #5] Lưới runtime thay thế `assertNoSecretsInPayload` — ALLOWLIST, chạy
 * trên MỌI response thật của `dictation-start`, không phụ thuộc ai có chạy
 * `verify:dictation-fn` hay không (script đó cần Supabase local, KHÔNG nằm trong
 * `verify:offline`, dễ bị bỏ qua lúc vá gấp).
 *
 * Ném lỗi (caller bắt và trả 500) nếu object có khoá nằm NGOÀI danh sách cho phép
 * — vd. một trường vô tình lọt vào từ `...rest` spread ở một lần sửa sau này.
 */
export function assertPayloadKeysSubset(
  obj: Record<string, unknown>,
  allowedKeys: string[],
): void {
  const allowed = new Set(allowedKeys)
  const extra = Object.keys(obj).filter((k) => !allowed.has(k))
  if (extra.length > 0) {
    throw new Error(
      `dictation-start: payload chứa khoá NGOÀI allowlist: ${extra.join(', ')}. ` +
        'Đây là lỗi lập trình — xem khối comment đầu dictation-payload.ts.',
    )
  }
}
