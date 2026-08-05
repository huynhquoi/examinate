/**
 * Nhớ token attempt theo slug link, để mở lại `/j/:slug` không phải gõ tên lần nữa.
 *
 * ─── VÌ SAO PHẢI NHỚ ───────────────────────────────────────────────────────
 *
 * Thứ học sinh có trong Zalo là `/j/:slug`, KHÔNG phải `/t/:token` — nên em ấy mở lại
 * đúng link đó sau mỗi lần F5. Không nhớ thì mỗi lần mở là gõ tên lại, và
 * `rejoin_count` (tín hiệu gian lận DUY NHẤT mô hình này cho) đầy nhiễu tới mức vô
 * dụng. Nhớ rồi thì `rejoin_count > 0` nghĩa là THẬT SỰ có người gõ tên ở máy khác.
 *
 * CHỈ lưu token. KHÔNG lưu tên: nhập lại đúng tên = vào lại bài, nên tên là
 * credential — và một credential nằm trong localStorage là một credential đọc được
 * bằng DevTools trên máy dùng chung.
 */
import { safeLocalStorage } from './use-answer-store'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Cùng khuôn `answerStorageKey`: một tiền tố, một khoá, không dồn nhiều thứ vào một ô. */
export const joinTokenKey = (slug: string) => `examinate:join:${slug}`

/**
 * Đọc qua `safeLocalStorage()` — nó bọc try/catch quanh CHÍNH accessor
 * `window.localStorage`, thứ ném `SecurityError` khi cookie bị chặn bằng policy
 * (HANDOFF §4.12). Ném trong thân component là cả cây React unmount thành trang trắng.
 *
 * Kiểm dạng UUID trước khi trả: localStorage là vùng NGƯỜI DÙNG SỬA ĐƯỢC, và một giá
 * trị rác ở đây thành `navigate('/t/<rác>')` — màn hình lỗi nói sai nguyên nhân.
 */
export function readJoinToken(slug: string): string | null {
  const store = safeLocalStorage()
  if (!store) return null
  try {
    const token = store.getItem(joinTokenKey(slug))
    return token !== null && UUID_RE.test(token) ? token : null
  } catch {
    return null
  }
}

export function saveJoinToken(slug: string, token: string): void {
  const store = safeLocalStorage()
  if (!store) return
  try {
    store.setItem(joinTokenKey(slug), token)
  } catch {
    // Quota đầy hoặc chế độ riêng tư. KHÔNG chặn đường vào bài — em ấy vẫn thi được,
    // chỉ là lần mở link sau phải gõ tên lại.
  }
}

/**
 * Quên một token đã chết, để `/j/:slug` hỏi lại tên thay vì chuyển tiếp mãi vào lỗi.
 *
 * ─── LỐI CHẾT MÀ HÀM NÀY MỞ RA ─────────────────────────────────────────────
 *
 * Nhớ token là thứ làm `rejoin_count` có nghĩa, nhưng nó tạo một cái bẫy: GV bấm
 * "Xoá lượt" (có thật, dùng khi gặp sự cố) thì token trong máy học sinh thành vô
 * dụng — mà em ấy chỉ có `/j/:slug` trong Zalo. Mở lại link đó là bị chuyển thẳng
 * sang `/t/<token chết>` → màn hình lỗi, và KHÔNG BAO GIỜ thấy lại form nhập tên,
 * vì localStorage vẫn giữ token cũ. Em ấy bị khoá ngoài buổi thi không đường ra.
 *
 * Nên khi `/t/:token` gặp `InvalidTokenError`, nó gọi hàm này: mọi khoá join đang
 * trỏ vào token đó bị xoá, và lần mở link kế tiếp lại hỏi tên như lần đầu.
 *
 * Quét theo GIÁ TRỊ chứ không theo slug: trang thi chỉ biết token, nó không biết em
 * ấy vào bằng link nào — và không nên biết.
 */
export function forgetJoinToken(token: string): void {
  const store = safeLocalStorage()
  if (!store) return
  try {
    const doomed: string[] = []
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i)
      if (key !== null && key.startsWith('examinate:join:') && store.getItem(key) === token) {
        doomed.push(key)
      }
    }
    // Xoá SAU khi quét xong: `removeItem` giữa vòng lặp làm chỉ số trôi và bỏ sót khoá.
    for (const key of doomed) store.removeItem(key)
  } catch {
    // localStorage không dùng được — cũng có nghĩa là không có token nào bị nhớ.
  }
}
