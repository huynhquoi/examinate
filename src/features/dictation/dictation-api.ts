/**
 * Đường dây tới `dictation-start` (phase 02, luyện nghe điền từ). `fetch` THUẦN —
 * route `/dictation` nằm ngoài subtree `/teacher` nên không có `QueryClientProvider`
 * nào để dùng (CLAUDE.md §7), cùng khuôn `practice-api.ts`.
 *
 * `FUNCTIONS_BASE` khai lại tại chỗ, đúng tiền lệ `practice-api.ts`.
 */
import { MalformedPayloadError } from '@/features/exam/exam-errors'
import { PracticeRejectedError } from '@/features/practice/practice-api'
import type { DictationGroup, DictationResult } from './dictation-types'
import { withFunctionRegion } from '@/lib/edge-function-region'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL

if (!SUPABASE_URL) {
  throw new Error('Thiếu VITE_SUPABASE_URL. Xem .env.example.')
}

const FUNCTIONS_BASE = `${SUPABASE_URL}/functions/v1`

const readJson = (res: Response) =>
  res.json().catch(() => null) as Promise<Record<string, unknown> | null>

/**
 * [Red Team #1] `dictation-start` trả 403 cho HAI lý do khác nhau: token định danh
 * chết (`rejectIdentity()`) VÀ đề chưa mở luyện tập (`PRACTICE_ERRORS.PRACTICE_CLOSED`,
 * cũng status 403) — 403 ĐA NGHĨA, cùng hình dạng `practiceStart`/`practiceSubmit`,
 * KHÁC HẲN `practiceHub` (403 CHỈ có một nghĩa: token chết).
 *
 * Vì vậy hàm này TUYỆT ĐỐI KHÔNG ném `IdentityExpiredError` — lớp đó dành riêng cho
 * 403 đơn nghĩa của `practiceHub` (đọc doc-comment của chính nó ở `practice-api.ts`:
 * "KHÔNG dùng cho 403 của `practiceStart`/`practiceSubmit`"). Ném nhầm ở đây sẽ
 * khiến call site xử lý bằng cách QUÊN token định danh hợp lệ của học sinh — chỉ vì
 * lý do thật là "đề chưa bật luyện tập", không phải "token chết". Mirror ĐÚNG khuôn
 * `practiceStart`: mọi 4xx (bao gồm 403) → `PracticeRejectedError` với message
 * NGUYÊN VĂN của server — server là nơi duy nhất biết nên nói gì.
 */
export async function dictationStart(
  identityToken: string,
  examId: string,
): Promise<DictationGroup[]> {
  const res = await fetch(`${FUNCTIONS_BASE}/${withFunctionRegion('dictation-start')}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identityToken, examId }),
  })

  if (res.status >= 400 && res.status < 500) {
    const body = await readJson(res)
    throw new PracticeRejectedError(
      typeof body?.message === 'string' ? body.message : 'Không mở được luyện nghe cho đề này.',
    )
  }
  if (!res.ok) throw new Error(`dictation-start lỗi ${res.status}`)

  const body = await readJson(res)
  if (!Array.isArray(body?.groups)) {
    throw new MalformedPayloadError('Máy chủ không trả đúng danh sách đoạn luyện nghe.')
  }
  return body.groups as DictationGroup[]
}

export type DictationSubmitArgs = {
  examId: string
  groupId: string
  /** Theo thứ tự `index` liên tục của `parseMarkedText` — mảng, không phải map. */
  answers: string[]
  blankCount: number
  durationSeconds: number
}

/**
 * Nộp một lượt luyện nghe điền từ. Cùng khuôn 403 với `dictationStart` —
 * `PracticeRejectedError` cho MỌI 4xx, KHÔNG `IdentityExpiredError` (403 ở đây có
 * thể là `dictation_changed`/`exam_unavailable`, không phải "token chết").
 */
export async function dictationSubmit(
  identityToken: string,
  args: DictationSubmitArgs,
): Promise<DictationResult> {
  const res = await fetch(`${FUNCTIONS_BASE}/${withFunctionRegion('dictation-submit')}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identityToken, ...args }),
  })

  if (res.status >= 400 && res.status < 500) {
    const body = await readJson(res)
    throw new PracticeRejectedError(
      typeof body?.message === 'string' ? body.message : 'Nộp bài luyện nghe thất bại.',
    )
  }
  if (!res.ok) throw new Error(`dictation-submit lỗi ${res.status}`)

  const body = await readJson(res)
  if (body === null || !Array.isArray(body.answers) || !Array.isArray(body.correct)) {
    throw new MalformedPayloadError('Máy chủ không trả đúng kết quả luyện nghe.')
  }
  return body as unknown as DictationResult
}
