/**
 * Đồng hồ đếm ngược — HÀM THUẦN. NEVER #3.
 *
 * Client CHỈ HIỂN THỊ. Deadline do server tính và gửi trong `start-attempt`;
 * không có phép tính nào ở đây tạo ra thời gian mới, chúng chỉ diễn giải mốc
 * server đã chốt.
 *
 * ─── VẤN ĐỀ: ĐỒNG HỒ MÁY HỌC SINH SAI ──────────────────────────────────────
 *
 * Học sinh thi tại nhà, trên máy của mình. Một máy lệch giờ 10 phút không phải
 * chuyện lạ. Đếm ngược bằng `new Date(deadline) - Date.now()` thẳng thì máy chạy
 * nhanh 10 phút sẽ thấy hết giờ sớm 10 phút — mất trắng 10 phút làm bài.
 *
 * Cách chữa: `start-attempt` trả kèm `serverNow`. Lúc nhận payload ta đo lệch
 * giữa hai đồng hồ MỘT LẦN, rồi mọi phép đếm sau đó cộng lệch đó vào. Đồng hồ
 * máy vẫn *chạy* đúng nhịp (1 giây vẫn là 1 giây), chỉ *điểm gốc* là sai — nên
 * hiệu chỉnh gốc một lần là đủ, không cần đồng bộ lại liên tục.
 */

/**
 * Lệch giữa đồng hồ server và đồng hồ máy học sinh, tính bằng ms.
 *
 * Dương = máy học sinh CHẠY CHẬM so với server.
 *
 * Đo tại thời điểm nhận payload nên nó đã bao gồm cả độ trễ mạng một chiều. Với
 * bài thi 75 phút thì vài trăm ms không đáng kể — sai lệch cần lo là hàng phút,
 * và loại đó thì phép đo này bắt được trọn.
 */
export function computeClockSkewMs(serverNowIso: string, clientNowMs: number): number {
  const server = new Date(serverNowIso).getTime()
  // Server gửi rác thì thà không hiệu chỉnh còn hơn hiệu chỉnh bằng NaN — NaN
  // lan vào mọi phép trừ phía sau và biến đồng hồ thành "--:--" vĩnh viễn.
  if (!Number.isFinite(server)) return 0
  return server - clientNowMs
}

/** "Bây giờ" theo đồng hồ SERVER, suy ra từ đồng hồ máy + lệch đã đo. */
export function serverNowMs(clientNowMs: number, skewMs: number): number {
  return clientNowMs + skewMs
}

/**
 * Còn bao nhiêu giây tới deadline. Không bao giờ âm.
 *
 * `null` khi chưa có deadline (section chưa bắt đầu) — caller phân biệt được
 * "chưa bắt đầu" với "hết giờ", hai trạng thái cần hiển thị khác nhau.
 */
export function secondsUntil(
  deadlineIso: string | null,
  clientNowMs: number,
  skewMs: number,
): number | null {
  if (deadlineIso === null) return null
  const deadline = new Date(deadlineIso).getTime()
  if (!Number.isFinite(deadline)) return null
  const remaining = deadline - serverNowMs(clientNowMs, skewMs)
  return Math.max(0, Math.floor(remaining / 1000))
}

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
