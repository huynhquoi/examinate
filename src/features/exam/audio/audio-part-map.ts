/**
 * Từ tổng offset (giây thứ mấy trong dòng Listening 45 phút) → đang ở file nào,
 * giây nào trong file đó. HÀM THUẦN.
 *
 * ─── VÌ SAO CẦN ─────────────────────────────────────────────────────────────
 *
 * Audio cắt thành 4 file theo part (§6), nhưng học sinh nghe nó như MỘT dòng liền
 * 45 phút. Server chỉ biết một con số: `listeningOffsetSeconds`. Reload giữa bài
 * thì client phải tự suy ra "file part 3, giây 214".
 *
 * Đây là chỗ lỗi lệch-một-giây trú ẩn, và sai ở đây nghĩa là học sinh resume vào
 * đúng chỗ nhưng SAI FILE — nghe lại một part đã qua, hoặc nhảy mất một part.
 * Nên nó là hàm thuần, tách khỏi React, test được cả biên.
 */

export type AudioPart = {
  part: number
  /** Đường dẫn TƯƠNG ĐỐI kèm token signed — ghép base URL bằng `mediaUrl()`. */
  path: string
  durationSeconds: number
}

export type AudioPosition = {
  /** Index trong mảng `parts` (0-based), KHÔNG phải số part TOEIC. */
  index: number
  /** Giây trong file đó. */
  offsetInPart: number
}

/**
 * Vị trí phát ứng với `totalOffset`.
 *
 * `null` = đã qua hết audio (offset ≥ tổng độ dài) → không còn gì để phát, client
 * chuyển sang Reading. Trả `null` thay vì kẹp về part cuối là có chủ đích: "hết
 * audio" và "đang ở cuối part 4" là hai trạng thái khác nhau, và gộp lại thì màn
 * hình sẽ phát lặp mấy giây cuối mãi.
 */
export function positionAt(parts: AudioPart[], totalOffset: number): AudioPosition | null {
  if (parts.length === 0) return null

  let remaining = Math.max(0, Math.floor(totalOffset))

  for (let index = 0; index < parts.length; index++) {
    const duration = parts[index].durationSeconds
    // `<` không phải `<=`: offset đúng bằng độ dài file nghĩa là file đó ĐÃ HẾT,
    // vị trí thuộc file kế tiếp (giây 0). Dùng `<=` là kẹt ở giây cuối mỗi part.
    if (remaining < duration) return { index, offsetInPart: remaining }
    remaining -= duration
  }

  return null
}

/** Tổng độ dài audio. Dùng để biết offset đã vượt hết chưa. */
export const totalDuration = (parts: AudioPart[]): number =>
  parts.reduce((sum, p) => sum + p.durationSeconds, 0)

/**
 * Sắp xếp theo số part TOEIC.
 *
 * Server đã `.order('part')`, nhưng thứ tự phát là ràng buộc mà SAI thì học sinh
 * nghe Part 3 trước Part 1 — không được dựa vào một bất biến không cưỡng chế ở
 * phía nhận. Sắp lại ở đây rẻ và chặn hẳn loại lỗi đó.
 */
export const inPlayOrder = (parts: AudioPart[]): AudioPart[] =>
  [...parts].sort((a, b) => a.part - b.part)
