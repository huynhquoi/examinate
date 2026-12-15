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
    message: 'Có hai bạn cùng tên. Báo giáo viên.',
  },
  JOIN_THROTTLED: {
    status: 429,
    error: 'join_throttled',
    message: 'Có quá nhiều lần nhập sai tên. Thử lại sau ít phút hoặc báo giáo viên.',
  },
  // Code name kept after the is_disabled rename; clients match on it.
  PRACTICE_CLOSED: {
    status: 403,
    error: 'practice_closed',
    message: 'Đề này không mở luyện tập.',
  },
  BAD_SCOPE: {
    status: 400,
    error: 'bad_scope',
    message: 'Không luyện được phần này.',
  },
  PART_EMPTY: {
    status: 400,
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
    message: 'Chưa nạp bảng điểm — báo giáo viên.',
  },
}

export function practiceErrorResponse(rpcMessage: string | null | undefined): Response | null {
  const token = (rpcMessage ?? '').split(':')[0].trim()
  const known = PRACTICE_ERRORS[token]
  if (!known) return null
  return json({ error: known.error, message: known.message }, known.status)
}
