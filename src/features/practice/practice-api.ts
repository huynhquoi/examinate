/**
 * Đường dây tới 4 Edge Function luyện tập (phase 02). `fetch` THUẦN — route
 * `/practice` nằm ngoài subtree `/teacher` nên không có `QueryClientProvider` nào để
 * dùng (CLAUDE.md §7).
 *
 * `FUNCTIONS_BASE` khai lại tại chỗ — mỗi module `fetch` thuần khai riêng, không dùng
 * chung một hằng số (xem cùng khuôn ở `dictation-api.ts`/`practice-history-api.ts`).
 *
 * `practice-history` (phase 04, `/history`) là Edge Function RIÊNG, cố tình KHÔNG
 * sống chung file — xem `practice-history-api.ts` (cùng tiền lệ `dictation-api.ts`
 * tách khỏi `exam-api.ts`: một file/nhóm edge function, giữ dưới 200 dòng).
 */
import { MalformedPayloadError } from '@/features/exam/exam-errors'
import type { PracticeHub, PracticeResult, PracticeSession } from './practice-types'
import { withFunctionRegion } from '@/lib/edge-function-region'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL

if (!SUPABASE_URL) {
  throw new Error('Thiếu VITE_SUPABASE_URL. Xem .env.example.')
}

const FUNCTIONS_BASE = `${SUPABASE_URL}/functions/v1`

/**
 * Server từ chối (4xx), và message của nó hiện NGUYÊN VĂN cho học sinh — server là
 * nơi duy nhất biết nên nói gì (cùng lý do `JoinRejectedError`).
 */
export class PracticeRejectedError extends Error {}

/**
 * 403 RIÊNG của `practiceHub`: token định danh không còn dùng được (rác, hoặc GV đã
 * xoá em này khỏi roster — `practice_identity_tokens` cascade theo). Route xử lý
 * bằng cách QUÊN token rồi hiện lại form nhập tên, TRONG CÙNG một bước.
 *
 * KHÔNG dùng cho 403 của `practiceStart`/`practiceSubmit` — ở hai hàm đó 403 còn có
 * thể là `practice_closed` (đề chưa bật luyện tập) hay lượt thuộc em khác, và những
 * lý do đó không nên bị hiểu nhầm thành "token chết".
 */
export class IdentityExpiredError extends Error {}

const readJson = (res: Response) =>
  res.json().catch(() => null) as Promise<Record<string, unknown> | null>

export async function practiceJoin(
  name: string,
): Promise<{ identityToken: string; studentName: string }> {
  const res = await fetch(`${FUNCTIONS_BASE}/${withFunctionRegion('practice-join')}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  })

  if (res.status >= 400 && res.status < 500) {
    const body = await readJson(res)
    throw new PracticeRejectedError(
      typeof body?.message === 'string'
        ? body.message
        : 'Không vào được. Kiểm tra lại họ tên rồi thử lần nữa.',
    )
  }
  if (!res.ok) throw new Error(`practice-join lỗi ${res.status}`)

  const body = await readJson(res)
  if (typeof body?.identityToken !== 'string' || typeof body?.studentName !== 'string') {
    throw new MalformedPayloadError('Máy chủ không trả về mã định danh.')
  }
  return { identityToken: body.identityToken, studentName: body.studentName }
}

export type PracticeHubInput = {
  page?: number
  /** `null`/bỏ qua = "Tất cả" (không lọc theo tag). */
  tagId?: string | null
  /** Tìm theo tiêu đề, không phân biệt hoa/thường. Rỗng/bỏ qua = không lọc. */
  q?: string
  /** `true` = chỉ đề có phần Nghe (dùng bởi `/dictation`, phase 02 Key Insight #5). */
  listeningOnly?: boolean
}

/**
 * `signal`: huỷ request cũ khi tham số hub đổi trước khi request trước kịp về
 * (gõ tìm nhanh, đổi tag/trang liên tiếp) — nơi gọi (`use-practice-hub-page.ts`)
 * truyền `AbortController.signal` của request hiện hành.
 */
export async function practiceHub(
  identityToken: string,
  input?: PracticeHubInput,
  signal?: AbortSignal,
): Promise<PracticeHub> {
  const res = await fetch(`${FUNCTIONS_BASE}/${withFunctionRegion('practice-hub')}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identityToken,
      page: input?.page ?? 1,
      tagId: input?.tagId ?? null,
      q: input?.q ?? '',
      listeningOnly: input?.listeningOnly ?? false,
    }),
    signal,
  })

  if (res.status === 403) throw new IdentityExpiredError('Không xác định được học sinh.')
  if (!res.ok) throw new Error(`practice-hub lỗi ${res.status}`)

  const body = await readJson(res)
  if (
    typeof body?.studentName !== 'string' ||
    !Array.isArray(body?.tags) ||
    !Array.isArray(body?.exams) ||
    typeof body?.page !== 'number' ||
    typeof body?.pageSize !== 'number' ||
    typeof body?.total !== 'number'
  ) {
    throw new MalformedPayloadError('Máy chủ không trả đúng danh sách đề.')
  }
  return body as unknown as PracticeHub
}

export type PracticeStartInput = {
  examId: string
  scope: 'full' | 'part'
  /** 1 hoặc nhiều part, trộn Nghe+Đọc tự do. Bỏ qua khi `scope: 'full'`. */
  parts?: number[]
  selfTimerSeconds?: number
}

export async function practiceStart(
  identityToken: string,
  input: PracticeStartInput,
): Promise<PracticeSession> {
  const res = await fetch(`${FUNCTIONS_BASE}/${withFunctionRegion('practice-start')}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identityToken,
      examId: input.examId,
      scope: input.scope,
      parts: input.parts ?? null,
      selfTimerSeconds: input.selfTimerSeconds ?? null,
    }),
  })

  if (res.status >= 400 && res.status < 500) {
    const body = await readJson(res)
    throw new PracticeRejectedError(
      typeof body?.message === 'string'
        ? body.message
        : 'Không bắt đầu được lượt luyện tập này.',
    )
  }
  if (!res.ok) throw new Error(`practice-start lỗi ${res.status}`)

  const body = await readJson(res)
  if (
    typeof body?.practiceAttemptId !== 'string' ||
    !Array.isArray(body?.groups) ||
    !Array.isArray(body?.questions) ||
    // Thiếu/không phải số (vd. `practice-start` bản cũ chưa deploy) → `7200 - undefined`
    // = NaN ở đồng hồ full test, và NaN lọt qua guard `remaining > 0` → tự nộp bài
    // TRỐNG ngay khi mount. Báo lỗi thay vì nộp hộ.
    !Number.isFinite(body?.elapsedSeconds)
  ) {
    throw new MalformedPayloadError('Máy chủ không trả đúng đề luyện tập.')
  }
  return body as unknown as PracticeSession
}

export async function practiceSubmit(
  identityToken: string,
  practiceAttemptId: string,
  answers: Record<string, string>,
  /** Từ lúc màn `doing` mount tới lúc bấm nộp/tự nộp (phase 03) — mọi scope đều
   *  gửi, server tự kẹp theo `started_at` + trần, KHÔNG quyết định điểm. */
  durationSeconds: number,
): Promise<PracticeResult> {
  const res = await fetch(`${FUNCTIONS_BASE}/${withFunctionRegion('practice-submit')}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identityToken, practiceAttemptId, answers, durationSeconds }),
  })

  if (res.status >= 400 && res.status < 500) {
    const body = await readJson(res)
    throw new PracticeRejectedError(
      typeof body?.message === 'string'
        ? body.message
        : 'Không nộp được lượt luyện tập này.',
    )
  }
  if (!res.ok) throw new Error(`practice-submit lỗi ${res.status}`)

  const body = await readJson(res)
  if (
    body === null ||
    typeof body.score !== 'object' ||
    body.score === null ||
    !Array.isArray(body.questions) ||
    !Array.isArray(body.groups)
  ) {
    throw new MalformedPayloadError('Máy chủ không trả kết quả sau khi nộp bài.')
  }
  return body as unknown as PracticeResult
}
