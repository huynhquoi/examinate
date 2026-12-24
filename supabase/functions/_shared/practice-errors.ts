import { json } from './http.ts'

type PracticeErrorEntry = { status: number; error: string; message: string }

export const PRACTICE_ERRORS: Record<string, PracticeErrorEntry> = {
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
