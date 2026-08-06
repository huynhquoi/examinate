/**
 * Nhớ token định danh luyện tập trong localStorage — MỘT khoá duy nhất, KHÔNG theo
 * đề (khác `join-token-store.ts`, theo từng slug link).
 *
 * `/practice` tái dùng CÙNG một token cho MỌI đề (phase-03.md, quyết định #8 của
 * plan): gõ tên một lần, luyện bao nhiêu đề cũng không phải gõ lại.
 *
 * KHÔNG lưu tên. Tên là credential — nhập lại đúng tên là nhận lại token
 * (CLAUDE.md §4, cùng lý do áp cho `join-token-store.ts`).
 */
import { safeLocalStorage } from '@/features/exam/use-answer-store'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const KEY = 'examinate:practice-identity'

/**
 * Đọc token, kiểm dạng UUID TRƯỚC khi trả.
 *
 * localStorage là vùng người dùng sửa được — một giá trị rác ở đây sẽ đi thẳng vào
 * body của `practice-hub` và trả về đúng câu 403 "không xác định được học sinh".
 * Không sai, nhưng lọc ở đây khỏi tốn một round-trip cho một giá trị chắc chắn hỏng.
 */
export function readIdentityToken(): string | null {
  const store = safeLocalStorage()
  if (!store) return null
  try {
    const token = store.getItem(KEY)
    return token !== null && UUID_RE.test(token) ? token : null
  } catch {
    return null
  }
}

export function saveIdentityToken(token: string): void {
  const store = safeLocalStorage()
  if (!store) return
  try {
    store.setItem(KEY, token)
  } catch {
    // Quota đầy hoặc chế độ riêng tư. KHÔNG chặn đường luyện tập — chỉ là lần mở
    // trang sau phải gõ tên lại.
  }
}

/**
 * Quên token đã chết — gọi khi `practice-hub` trả 403 (token rác, hoặc GV đã xoá
 * em này khỏi roster nên `practice_identity_tokens` cascade theo).
 *
 * Caller phải hiện lại form nhập tên NGAY sau khi gọi hàm này, TRONG CÙNG một bước —
 * khác `/j/:slug` (hai bước, vì ở đó `start-attempt` đóng dấu giờ nên phải tách
 * riêng). `practice-hub` không đóng dấu gì, nên không có lý do gì phải tách hai bước
 * ở đây. Token chết mà không có lối ra là khoá học sinh ngoài vĩnh viễn
 * (phase-03.md, Key Insights — bài học đã trả giá ở plan link lớp).
 */
export function forgetIdentityToken(): void {
  const store = safeLocalStorage()
  if (!store) return
  try {
    store.removeItem(KEY)
  } catch {
    // Không xoá được thì cũng không có gì thêm để làm.
  }
}
