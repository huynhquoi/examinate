/**
 * Đường dây tới `get-result`. `fetch` THUẦN, cùng lý do như `exam-api.ts` (§7).
 *
 * Trang kết quả nằm ở route `/t/:token` của học sinh, tức NGOÀI subtree `/teacher`
 * nên nó không có `QueryClientProvider` — dùng TanStack Query ở đây là không chạy
 * được, đúng như thiết kế.
 */
import { InvalidTokenError, MalformedPayloadError } from '@/features/exam/exam-errors'
import type { ExamResult } from './result-types'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL

if (!SUPABASE_URL) {
  throw new Error('Thiếu VITE_SUPABASE_URL. Xem .env.example.')
}

/**
 * Kiểm hình dạng lúc RUNTIME — `as ExamResult` bị xoá lúc compile.
 *
 * Riêng ở đây có một field PHẢI kiểm chặt: `reviewUnlocked`. Nếu server trả thiếu nó
 * thì `undefined` là falsy, UI sẽ hiện màn hình khoá — tức fail-closed, hướng an
 * toàn. Nhưng im lặng thì GV mở review rồi mà học sinh không thấy gì và không ai
 * biết vì sao. Nên đòi nó phải là boolean thật.
 */
function assertValidResult(json: unknown): ExamResult {
  const p = json as Record<string, unknown> | null
  if (p === null || typeof p !== 'object') {
    throw new MalformedPayloadError('Máy chủ trả về dữ liệu không đọc được.')
  }

  const missing = [
    typeof p.reviewUnlocked === 'boolean' ? null : 'reviewUnlocked',
    typeof p.attemptId === 'string' ? null : 'attemptId',
    p.score !== null && typeof p.score === 'object' ? null : 'score',
    Array.isArray(p.breakdown) ? null : 'breakdown',
    // Nhánh MỞ phải kèm đủ hai mảng — thiếu là `.map()` nổ trong lúc render.
    p.reviewUnlocked !== true || Array.isArray(p.questions) ? null : 'questions',
    p.reviewUnlocked !== true || Array.isArray(p.groups) ? null : 'groups',
  ].filter((f): f is string => f !== null)

  if (missing.length > 0) {
    throw new MalformedPayloadError(`Dữ liệu kết quả thiếu field: ${missing.join(', ')}.`)
  }
  return json as ExamResult
}

export async function fetchResult(token: string): Promise<ExamResult> {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/get-result`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  })

  // 403 gộp "token sai" với "chưa nộp bài" — server cố ý không phân biệt (§8, và
  // để không thành oracle). Câu chữ lấy từ server.
  if (res.status === 403) {
    const body = await res.json().catch(() => null)
    throw new InvalidTokenError(body?.message ?? 'Link không hợp lệ hoặc đã hết hạn.')
  }
  if (!res.ok) {
    throw new Error(`get-result thất bại: HTTP ${res.status}`)
  }

  return assertValidResult(await res.json())
}
