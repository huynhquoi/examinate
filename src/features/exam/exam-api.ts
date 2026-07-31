/**
 * Đường dây tới Edge Function của trang thi. `fetch` THUẦN.
 *
 * ─── VÌ SAO KHÔNG DÙNG TANSTACK QUERY (CLAUDE.md §7) ────────────────────────
 *
 * Nguồn sự thật của đáp án là localStorage, không phải server cache — mà server
 * cache đúng là thứ TanStack Query sinh ra để quản lý. Đưa nó vào đây là lệch
 * phạm trù: hoặc phải chống lại nó, hoặc phải bypass nó. Thêm nữa `sendBeacon`
 * không phải promise nên không khớp mô hình mutation.
 *
 * Rào là CẤU TRÚC, không phải kỷ luật: `QueryClientProvider` chỉ tồn tại trong
 * subtree `/teacher` (phase 08), nên route này về mặt cấu trúc không chạm được —
 * không ai ở phiên sau "cải thiện" file này thành `useMutation` được.
 *
 * Cũng KHÔNG dùng `supabase-client.ts`: client đó mang publishable key và dùng
 * cho auth GV. Học sinh không có tài khoản; đường đi của học sinh là token trong
 * body, không qua PostgREST.
 */
import type { AnswerMap } from './answer-storage'
import {
  AttemptFinalizedError,
  InvalidTokenError,
  MalformedPayloadError,
  ScoreTableMissingError,
} from './exam-errors'
import type { AttemptScore, StartAttemptResult } from './exam-types'
import { assertValidSession } from './validate-payload'

// Re-export để caller không phải biết lỗi nằm ở module nào.
export {
  AttemptFinalizedError,
  InvalidTokenError,
  MalformedPayloadError,
  ScoreTableMissingError,
} from './exam-errors'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL

if (!SUPABASE_URL) {
  throw new Error('Thiếu VITE_SUPABASE_URL. Xem .env.example.')
}

const FUNCTIONS_BASE = `${SUPABASE_URL}/functions/v1`

/**
 * Ghép path tương đối của media với base URL.
 *
 * Signed path do server trả về CỐ Ý là tương đối — ở local stack `SUPABASE_URL`
 * mà Edge Function thấy là hostname nội bộ Docker (`http://kong:8000`), không
 * resolve được ở máy học sinh. Xem `_shared/signed-urls.ts`.
 */
export const mediaUrl = (relativePath: string) => `${SUPABASE_URL}${relativePath}`

/**
 * Đổi token lấy đề. Cũng là hàm đóng dấu mốc bắt đầu ở server.
 *
 * Gọi lại KHÔNG reset đồng hồ — server chỉ đóng dấu một lần (`is null` guard
 * trong `start-attempt`), nên reload không phải cách gian lận.
 */
export async function startAttempt(token: string): Promise<StartAttemptResult> {
  const res = await fetch(`${FUNCTIONS_BASE}/start-attempt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  })

  if (res.status === 403) {
    const body = await res.json().catch(() => null)
    throw new InvalidTokenError(body?.message ?? 'Link không hợp lệ hoặc đã hết hạn.')
  }
  if (!res.ok) throw new Error(`start-attempt lỗi ${res.status}`)

  return assertValidSession(await res.json())
}

export type SyncResult = {
  ok: true
  syncedCount: number
  rejectedCount?: number
  /** Server đặt `'submitted'` khi lượt thi đã chốt và nó ĐÃ BỎ snapshot này. */
  phase?: 'submitted'
}

/**
 * Đẩy TOÀN BỘ map đáp án (không phải delta).
 *
 * Gửi cả map làm `sync-answers` idempotent tự nhiên: nhịp 120s trùng với
 * `visibilitychange` cũng không gây hại. Với 200 câu thì payload ~10 KB —
 * không đáng để tối ưu thành delta và phải tự quản lý việc hoà giải.
 */
export async function syncAnswers(token: string, answers: AnswerMap): Promise<SyncResult> {
  const res = await fetch(`${FUNCTIONS_BASE}/sync-answers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, answers }),
  })

  if (res.status === 403) throw new InvalidTokenError('Lượt thi không còn hợp lệ.')
  if (!res.ok) throw new Error(`sync-answers lỗi ${res.status}`)

  const result = (await res.json()) as SyncResult
  // 200 nhưng server đã bỏ snapshot — xem `AttemptFinalizedError`.
  if (result.phase === 'submitted') {
    throw new AttemptFinalizedError('Lượt thi đã được nộp — bài làm thêm không được lưu.')
  }
  return result
}

/**
 * Đẩy snapshot trong `beforeunload`.
 *
 * `fetch` thường bị HUỶ khi trang đang đóng — trình duyệt không có nghĩa vụ chờ
 * một request của tài liệu đã chết. `sendBeacon` thì được đảm bảo gửi tiếp sau khi
 * trang biến mất; đó là toàn bộ lý do nó tồn tại.
 *
 * Đánh đổi: KHÔNG đặt được header và KHÔNG đọc được response. Cả hai đều chấp
 * nhận được ở đây —
 *   - Không cần header: `sync-answers` có `verify_jwt = false` nên không đòi
 *     apikey. Nếu phiên sau bật `verify_jwt` lên thì trigger này sẽ im lặng
 *     thất bại — xem ghi chú ở `config.toml`.
 *   - Không cần response: đây là phát bắn cuối, không có ai còn sống để xử lý kết quả.
 *
 * ─── PHẢI LÀ `text/plain`, KHÔNG ĐƯỢC `application/json` ────────────────────
 *
 * Bẫy này đã sập một lần, và nó sập ÂM THẦM. `sendBeacon` gửi ở mode `no-cors`,
 * mode đó chỉ cho phép Content-Type thuộc danh sách an toàn của CORS —
 * `application/json` KHÔNG thuộc danh sách. Đặt type đó thì trình duyệt buộc phải
 * preflight, và preflight thất bại vì `sync-answers` trả
 * `Access-Control-Allow-Origin: *` trong khi beacon luôn ở credentials mode
 * `include` (wildcard không hợp lệ khi có credentials).
 *
 * Kết quả: đúng cái trigger cứu bài lúc đóng tab bị chặn, chỉ để lại một dòng đỏ
 * trong console mà không ai đang thi nhìn thấy.
 *
 * `text/plain` thuộc danh sách an toàn → không preflight → request đi được.
 * `sync-answers` dùng `req.json()` nên không quan tâm Content-Type;
 * `verify:sync-answers` có phép thử riêng cho đường `text/plain` này.
 *
 * Trả `false` khi trình duyệt từ chối (thường là quá hạn mức beacon) → caller thử
 * `fetch keepalive` như lớp cuối.
 */
export function syncAnswersBeacon(token: string, answers: AnswerMap): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.sendBeacon !== 'function') {
    return false
  }
  const blob = new Blob([JSON.stringify({ token, answers })], { type: 'text/plain' })
  try {
    return navigator.sendBeacon(`${FUNCTIONS_BASE}/sync-answers`, blob)
  } catch {
    return false
  }
}

/**
 * Lớp cuối khi `sendBeacon` từ chối. `keepalive` cho request sống qua lúc trang
 * đóng, giới hạn 64 KB — snapshot 200 câu chỉ ~10 KB nên dư sức.
 */
export function syncAnswersKeepalive(token: string, answers: AnswerMap): void {
  void fetch(`${FUNCTIONS_BASE}/sync-answers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, answers }),
    keepalive: true,
  }).catch(() => {
    // Trang đang đóng. Không có gì làm thêm — nhịp 120s là lớp chính, không phải đây.
  })
}

export type SubmitResult = {
  score: AttemptScore
  /** Đã chốt trước đó (cron, hoặc tab/máy khác) — không chấm lại. */
  alreadySubmitted: boolean
}

/**
 * Nộp bài: gửi snapshot cuối rồi chốt + chấm.
 *
 * Gửi kèm `answers` chứ không dựa vào `flush()` đã chạy trước: `submit-attempt`
 * ghi đáp án TRƯỚC khi chấm, nên gọi hàm này là đủ để bài không mất, kể cả khi
 * nhịp sync gần nhất thất bại.
 */
export async function submitAttempt(
  token: string,
  answers: AnswerMap,
): Promise<SubmitResult> {
  const res = await fetch(`${FUNCTIONS_BASE}/submit-attempt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, answers }),
  })

  if (res.status === 403) throw new InvalidTokenError('Lượt thi không còn hợp lệ.')

  if (res.status === 503) {
    const body = await res.json().catch(() => null)
    if (body?.error === 'score_table_missing') {
      throw new ScoreTableMissingError(body.message)
    }
    throw new Error('submit-attempt lỗi 503')
  }

  if (!res.ok) throw new Error(`submit-attempt lỗi ${res.status}`)

  const body = (await res.json()) as {
    score?: AttemptScore
    alreadySubmitted?: boolean
  }
  if (body.score === undefined) {
    throw new MalformedPayloadError('Máy chủ không trả điểm sau khi nộp bài.')
  }
  return { score: body.score, alreadySubmitted: body.alreadySubmitted === true }
}
