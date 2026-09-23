/**
 * Định dạng đếm ngược — HÀM THUẦN. Dùng bởi các phiên luyện tập có đồng hồ tự chọn
 * (`self_timer_seconds`, đếm ở CLIENT — không có đồng hồ server để hiệu chỉnh lệch
 * giờ máy như trang thi cũ).
 */

/**
 * Định dạng `mm:ss`, hoặc `h:mm:ss` khi còn từ 1 giờ.
 *
 * Reading dài 75 phút nên "75:00" đọc được nhưng khó ước lượng nhanh; "1:15:00"
 * thì thấy ngay còn hơn một tiếng.
 */
export function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const hours = Math.floor(s / 3600)
  const minutes = Math.floor((s % 3600) / 60)
  const seconds = s % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`
}

/** Còn ≤ 5 phút → đổi màu cảnh báo. */
export const COUNTDOWN_WARNING_SECONDS = 300
