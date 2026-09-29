/**
 * `practice-history` (phase 04) — Edge Function RIÊNG cho `/history`, hai action
 * `list`/`detail`. Tách khỏi `practice-api.ts` (không nhồi vào file đó) — cùng tiền
 * lệ `dictation-api.ts` tách khỏi `exam-api.ts`: một file/nhóm edge function, giữ
 * mỗi file dưới 200 dòng.
 *
 * `fetch` THUẦN, KHÔNG TanStack Query — `/history` nằm ngoài subtree `/teacher`
 * (CLAUDE.md §7). `FUNCTIONS_BASE` khai lại tại chỗ, đúng tiền lệ `practice-api.ts`.
 *
 * 403 dùng `PracticeRejectedError` (tái dùng từ `practice-api.ts`), KHÔNG
 * `IdentityExpiredError` — ở action `detail`, 403 có thể là "lượt này thuộc về em
 * khác", không phải "token chết": `practice-history/detail-action.ts` dùng CHUNG
 * `rejectIdentity()` cho cả hai lý do, phía server không phân biệt được. Hiểu nhầm
 * thành token chết rồi tự động quên token/đá em đang xem lại bài về form nhập tên
 * là sai cho một lỗi vô hại — trang `/history` cũng không có máy trạng thái nào để
 * mà tự làm việc đó.
 */
import { MalformedPayloadError } from '@/features/exam/exam-errors'
import { PracticeRejectedError } from './practice-api'
import type { PracticeHistoryList, PracticeResult } from './practice-types'
import { withFunctionRegion } from '@/lib/edge-function-region'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL

if (!SUPABASE_URL) {
  throw new Error('Thiếu VITE_SUPABASE_URL. Xem .env.example.')
}

const FUNCTIONS_BASE = `${SUPABASE_URL}/functions/v1`

const readJson = (res: Response) =>
  res.json().catch(() => null) as Promise<Record<string, unknown> | null>

async function fetchHistory(
  identityToken: string,
  action: 'list' | 'detail',
  extra: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const res = await fetch(`${FUNCTIONS_BASE}/${withFunctionRegion('practice-history')}`, {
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
          ? 'Không tải được lịch sử luyện tập.'
          : 'Không xem được lượt này.',
    )
  }
  if (!res.ok) throw new Error(`practice-history lỗi ${res.status}`)

  const body = await readJson(res)
  if (body === null) throw new MalformedPayloadError('Máy chủ không trả dữ liệu.')
  return body
}

export async function practiceHistoryList(
  identityToken: string,
  examId?: string,
): Promise<PracticeHistoryList> {
  const body = await fetchHistory(identityToken, 'list', { examId: examId ?? null })
  if (!Array.isArray(body.attempts)) {
    throw new MalformedPayloadError('Máy chủ không trả đúng danh sách lịch sử.')
  }
  return body as unknown as PracticeHistoryList
}

export async function practiceHistoryDetail(
  identityToken: string,
  practiceAttemptId: string,
): Promise<PracticeResult> {
  const body = await fetchHistory(identityToken, 'detail', { practiceAttemptId })
  if (
    typeof body.score !== 'object' ||
    body.score === null ||
    !Array.isArray(body.questions) ||
    !Array.isArray(body.groups)
  ) {
    throw new MalformedPayloadError('Máy chủ không trả đúng dữ liệu xem lại.')
  }
  return body as unknown as PracticeResult
}
