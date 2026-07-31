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
import type { StartAttemptResult } from './exam-types'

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

/** Lỗi có phân biệt được token sai với sự cố mạng — UI cần nói khác nhau. */
export class InvalidTokenError extends Error {}

/**
 * Payload không đúng hình dạng đã hẹn.
 *
 * `as StartAttemptResult` là một lời KHẲNG ĐỊNH, không phải một phép kiểm — nó bị
 * xoá sạch lúc compile. Nếu server đổi tên field, hoặc một proxy trả về JSON hợp
 * lệ nhưng thiếu `questions`, thì `res.json()` vẫn parse thành công, type assertion
 * vẫn "đúng", và cái nổ là `session.questions.filter(...)` — **trong lúc render**,
 * tức là trang trắng (xem `ErrorBoundary`).
 *
 * Kiểm ở đây biến lỗi-lúc-render thành lỗi-lúc-fetch, và lỗi lúc fetch đã có sẵn
 * đường xử lý tử tế trong `take-exam.tsx`.
 */
export class MalformedPayloadError extends Error {}

/**
 * Kiểm tối thiểu những field mà UI thực sự dereference. KHÔNG phải validate schema
 * đầy đủ — chỉ đủ để không có gì nổ trong lúc render.
 */
function assertValidSession(json: unknown): StartAttemptResult {
  const p = json as Record<string, unknown> | null
  if (p === null || typeof p !== 'object') {
    throw new MalformedPayloadError('Máy chủ trả về dữ liệu không đọc được.')
  }

  // Nhánh đã nộp: chỉ cần `score`, không có đề.
  if (p.phase === 'submitted') {
    if (p.score === null || typeof p.score !== 'object') {
      throw new MalformedPayloadError('Thiếu điểm trong dữ liệu bài đã nộp.')
    }
    return json as StartAttemptResult
  }

  const missing = [
    typeof p.attemptId === 'string' ? null : 'attemptId',
    Array.isArray(p.questions) ? null : 'questions',
    Array.isArray(p.groups) ? null : 'groups',
    Array.isArray(p.audioParts) ? null : 'audioParts',
    p.timing !== null && typeof p.timing === 'object' ? null : 'timing',
    p.exam !== null && typeof p.exam === 'object' ? null : 'exam',
    // `savedAnswers` rỗng là hợp lệ, nhưng nó phải là object.
    p.savedAnswers !== null && typeof p.savedAnswers === 'object' ? null : 'savedAnswers',
  ].filter((f): f is string => f !== null)

  if (missing.length > 0) {
    throw new MalformedPayloadError(`Dữ liệu đề thiếu field: ${missing.join(', ')}.`)
  }
  return json as StartAttemptResult
}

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
 * Lượt thi đã được chốt ở nơi khác — snapshot vừa gửi bị server BỎ.
 *
 * Vì sao phải là lỗi chứ không phải kết quả thành công: `sync-answers` trả HTTP
 * **200** cho trường hợp này (với client thì "đã nộp" là kết cục hợp lệ, không có
 * gì để thử lại). Nếu client chỉ nhìn `res.ok` thì nó sẽ coi là đã lưu, gọi
 * `markSynced`, tắt cờ dirty, và hiện "Đã lưu HH:MM" — trong khi đáp án học sinh
 * vừa chọn đã bị bỏ. Đó là mất bài ÂM THẦM kèm một dòng UI nói dối, đúng thứ cơ
 * chế của §7 tồn tại để tránh.
 *
 * Đường tới trạng thái này: cron auto-grade của phase 06 chốt một attempt quá hạn,
 * hoặc học sinh nộp ở tab/máy khác trong khi tab này còn mở.
 */
export class AttemptFinalizedError extends Error {}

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

/**
 * Nộp bài.
 *
 * `submit-attempt` thuộc PHASE 06 và chưa tồn tại. Hàm này gọi nó thật chứ không
 * giả lập: khi phase 06 lên, nút nộp bài chạy được mà không phải sửa gì ở đây.
 *
 * `NotImplementedError` để UI nói đúng sự thật với học sinh ("bài đã lưu, chức
 * năng nộp chưa lên") thay vì báo thành công giả — báo thành công giả là loại lỗi
 * làm học sinh đóng máy trong khi bài chưa được chốt.
 */
export class SubmitNotDeployedError extends Error {}

export async function submitAttempt(token: string): Promise<void> {
  const res = await fetch(`${FUNCTIONS_BASE}/submit-attempt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  })

  // 404 = function chưa deploy (phase 06 chưa làm). Phân biệt với 403 token sai.
  if (res.status === 404) {
    throw new SubmitNotDeployedError('Chức năng nộp bài chưa được triển khai (phase 06).')
  }
  if (res.status === 403) throw new InvalidTokenError('Lượt thi không còn hợp lệ.')
  if (!res.ok) throw new Error(`submit-attempt lỗi ${res.status}`)
}
