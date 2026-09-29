/**
 * Đường dây tới `dictation-history` (phase 04) — hai action `list`/`detail`.
 * `fetch` THUẦN, KHÔNG TanStack Query — route `/dictation/history` nằm ngoài
 * subtree `/teacher` (CLAUDE.md §7). Cùng khuôn `practice-history-api.ts`.
 *
 * 403 dùng `PracticeRejectedError` — CÙNG câu cho "token chết" VÀ "lượt của em
 * khác" (server không phân biệt được, `rejectIdentity()` dùng chung một câu cho cả
 * hai — xem `dictation-history/detail-action.ts`). KHÔNG đá về form nhập tên, cùng
 * nguyên tắc `practice-history-api.ts`.
 */
import { MalformedPayloadError } from '@/features/exam/exam-errors'
import { PracticeRejectedError } from '@/features/practice/practice-api'
import type { DictationAttemptDetail, DictationHistoryList } from './dictation-types'
import { withFunctionRegion } from '@/lib/edge-function-region'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL

if (!SUPABASE_URL) {
  throw new Error('Thiếu VITE_SUPABASE_URL. Xem .env.example.')
}

const FUNCTIONS_BASE = `${SUPABASE_URL}/functions/v1`

const readJson = (res: Response) =>
  res.json().catch(() => null) as Promise<Record<string, unknown> | null>

async function callHistory(
  identityToken: string,
  action: 'list' | 'detail',
  extra: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const res = await fetch(`${FUNCTIONS_BASE}/${withFunctionRegion('dictation-history')}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identityToken, action, ...extra }),
  })

  if (res.status >= 400 && res.status < 500) {
    const body = await readJson(res)
    throw new PracticeRejectedError(
      typeof body?.message === 'string'
        ? body.message
        : action === 'list'
          ? 'Không tải được lịch sử luyện nghe.'
          : 'Không xem được lượt này.',
    )
  }
  if (!res.ok) throw new Error(`dictation-history lỗi ${res.status}`)

  const body = await readJson(res)
  if (body === null) throw new MalformedPayloadError('Máy chủ không trả dữ liệu.')
  return body
}

export async function dictationHistoryList(
  identityToken: string,
  page: number,
): Promise<DictationHistoryList> {
  const body = await callHistory(identityToken, 'list', { page })
  if (!Array.isArray(body.attempts)) {
    throw new MalformedPayloadError('Máy chủ không trả đúng danh sách lịch sử.')
  }
  return body as unknown as DictationHistoryList
}

export async function dictationHistoryDetail(
  identityToken: string,
  attemptId: string,
): Promise<DictationAttemptDetail> {
  const body = await callHistory(identityToken, 'detail', { attemptId })
  if (!Array.isArray(body.answers) || !Array.isArray(body.correct)) {
    throw new MalformedPayloadError('Máy chủ không trả đúng dữ liệu xem lại.')
  }
  return body as unknown as DictationAttemptDetail
}
