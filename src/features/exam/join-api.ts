/**
 * Đường dây tới `join-exam` — đổi (slug link, họ tên) lấy token attempt.
 *
 * `fetch` THUẦN, cùng lý do như `exam-api.ts` (CLAUDE.md §7): route `/j/:slug` nằm
 * ngoài subtree `/teacher` nên không có `QueryClientProvider` nào để dùng, và đó là
 * chủ đích — rào bằng cấu trúc, không bằng kỷ luật.
 *
 * `FUNCTIONS_BASE` khai lại tại chỗ theo đúng tiền lệ `listening-api.ts` và
 * `result-api.ts`: một hằng số một dòng, không đáng một module dùng chung.
 */
import { MalformedPayloadError } from './exam-errors'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL

if (!SUPABASE_URL) {
  throw new Error('Thiếu VITE_SUPABASE_URL. Xem .env.example.')
}

const FUNCTIONS_BASE = `${SUPABASE_URL}/functions/v1`

/**
 * Server từ chối, và nó nói được LÝ DO cho học sinh.
 *
 * Khác `InvalidTokenError` ở một điểm quan trọng: message của lỗi này là thứ HIỆN
 * NGUYÊN VĂN lên form, vì `name_not_in_roster` phải nói ra được (em ấy cần biết là
 * gõ lại tên, không phải đi gọi giáo viên). Server là nơi duy nhất biết nên nói gì —
 * client dịch lại lần nữa là hai bản câu chữ sẽ trôi khỏi nhau.
 */
export class JoinRejectedError extends Error {}

export type JoinResult = {
  token: string
  /** `true` = vào lại bài đã có, không phải bài mới. Chỉ để hiển thị. */
  rejoined: boolean
}

export async function joinExam(slug: string, name: string): Promise<JoinResult> {
  const res = await fetch(`${FUNCTIONS_BASE}/join-exam`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slug, name }),
  })

  // 4xx = server đã cân nhắc và từ chối; message của nó là câu tử tế nhất ta có.
  // 5xx thì rơi xuống dưới thành `Error` chung — "thử lại" mới là câu đúng ở đó.
  if (res.status >= 400 && res.status < 500) {
    const body = await res.json().catch(() => null)
    throw new JoinRejectedError(
      body?.message ?? 'Không vào được. Kiểm tra lại link và họ tên rồi thử lần nữa.',
    )
  }
  if (!res.ok) throw new Error(`join-exam lỗi ${res.status}`)

  const body = (await res.json().catch(() => null)) as { token?: unknown; rejoined?: unknown } | null

  // Cùng lý do như `assertValidSession`: `as JoinResult` bị xoá lúc compile, nên
  // server đổi field là `navigate(undefined)` — URL `/t/undefined` và một màn hình
  // lỗi nói sai nguyên nhân.
  if (typeof body?.token !== 'string') {
    throw new MalformedPayloadError('Máy chủ không trả về mã vào bài.')
  }

  return { token: body.token, rejoined: body.rejoined === true }
}
