/**
 * Bảng dịch mã lỗi ASCII của 3 RPC luyện tập (`practice_identify`,
 * `practice_start_attempt`, `grade_practice_attempt`) sang tiếng Việt.
 *
 * MỘT `const` dùng chung cho `practice-join`, `practice-start`, `practice-submit` —
 * không phải chuỗi `if` rải rác ba nơi. Khoá là TOKEN đứng trước dấu `:` đầu trong
 * message của RPC (`TOKEN: mo ta`, xem migration `20260805180000_practice_mode.sql`).
 * Cùng khuôn với `join-exam`'s `ERRORS`.
 *
 * Thêm mã lỗi mà quên câu tiếng Việt thì rơi vào nhánh 500 chung (xem
 * `practiceErrorResponse` trả `null`) — không phải vào một câu mặc định trông như
 * đã xử lý.
 */
import { json } from './http.ts'

type PracticeErrorEntry = { status: number; error: string; message: string }

export const PRACTICE_ERRORS: Record<string, PracticeErrorEntry> = {
  NAME_NOT_IN_ROSTER: {
    status: 404,
    error: 'name_not_in_roster',
    message: 'Tên không có trong danh sách lớp. Gõ đúng như giáo viên đã nhập, có dấu.',
  },
  NAME_AMBIGUOUS: {
    status: 404,
    error: 'name_ambiguous',
    // KHÔNG nói tên nào, không nói em nào — tên là credential (CLAUDE.md §4).
    message: 'Có hai bạn cùng tên. Báo giáo viên.',
  },
  PRACTICE_CLOSED: {
    status: 403,
    error: 'practice_closed',
    // Gộp "đề không tồn tại" với "chưa bật luyện tập" — cùng chủ đích với RPC.
    message: 'Đề này không mở luyện tập.',
  },
  BAD_SCOPE: {
    status: 400,
    error: 'bad_scope',
    message: 'Không luyện được phần này.',
  },
  PART_EMPTY: {
    status: 400,
    // Cùng `error` với BAD_SCOPE có chủ đích: client chỉ cần biết "không luyện
    // được", không cần phân biệt lý do (phase-02.md, bảng mã lỗi).
    error: 'bad_scope',
    message: 'Không luyện được phần này.',
  },
  ATTEMPT_NOT_FOUND: {
    status: 404,
    error: 'attempt_not_found',
    message: 'Không tìm thấy lượt luyện tập.',
  },
  SCORE_TABLE_MISSING: {
    status: 503,
    error: 'score_table_missing',
    // Cùng câu `submit-attempt` đang dùng cho cùng tình huống (P0002).
    message: 'Chưa nạp bảng điểm — báo giáo viên.',
  },
}

/**
 * Dịch `error.message` thô của RPC (`TOKEN: mo ta`) sang `Response` tiếng Việt.
 *
 * `null` = mã lạ — RPC đổi mà bảng dịch không đổi theo, hoặc DB thật sự lỗi. Caller
 * tự log MÃ (KHÔNG log tên học sinh) rồi trả 500.
 */
export function practiceErrorResponse(rpcMessage: string | null | undefined): Response | null {
  const token = (rpcMessage ?? '').split(':')[0].trim()
  const known = PRACTICE_ERRORS[token]
  if (!known) return null
  return json({ error: known.error, message: known.message }, known.status)
}
