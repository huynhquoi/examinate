/**
 * Truy cập `localStorage` an toàn — dùng bởi `practice-identity-store.ts` để giữ
 * token định danh luyện tập.
 */

/**
 * Lấy `localStorage` mà không nổ. `null` = không dùng được.
 *
 * Chính CÁI ACCESSOR `window.localStorage` có thể ném `SecurityError` — không phải
 * chỉ `getItem`/`setItem`. Xảy ra khi cookie bị chặn hoàn toàn bằng policy, hoặc trên
 * trình duyệt bị quản lý khoá chặt. Đọc thuộc tính này trong thân render sẽ làm cả
 * cây React unmount thành trang trắng nếu không bọc try/catch.
 */
export function safeLocalStorage(): Storage | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}
