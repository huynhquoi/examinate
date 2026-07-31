/**
 * Dòng Listening = các đoạn audio NỐI LIÊN TIẾP. Từ tổng offset → đang ở đoạn nào,
 * giây nào trong đoạn đó. HÀM THUẦN.
 *
 * ─── VÌ SAO CẦN ─────────────────────────────────────────────────────────────
 *
 * Audio là MỘT FILE MỖI GROUP Listening (§6, migration `20260731160000`): Part 1/2
 * mỗi file một câu, Part 3/4 mỗi file một đoạn hội thoại 3 câu. Đề đầy đủ có 54 đoạn.
 * Học sinh nghe chúng như MỘT dòng liền; server chỉ biết một con số
 * (`listeningOffsetSeconds`). Reload giữa bài thì client phải tự suy ra "đoạn thứ 31,
 * giây 12".
 *
 * Đây cũng là thứ quyết định HIỆN CÂU NÀO: đoạn đang phát thuộc group nào thì hiện
 * đúng nhóm câu của group đó. Với băng liền 45 phút trước đây, app không có cách nào
 * biết điều này — nó phải hiện cả 100 câu và để học sinh tự dò.
 *
 * Đây là chỗ lỗi lệch-một-giây trú ẩn, và sai ở đây nghĩa là học sinh nghe đoạn này
 * nhưng thấy câu của đoạn khác. Nên nó là hàm thuần, tách khỏi React, test cả biên.
 *
 * ─── KHOẢNG NGHỈ NẰM TRONG CHÍNH FILE ──────────────────────────────────────
 *
 * KHÔNG có hằng số "nghỉ N giây giữa các câu" ở đâu cả. GV cắt file kèm đoạn im lặng
 * để trả lời, đúng như băng gốc. Nên timeline là phép NỐI THUẦN — không cộng thêm gì.
 */

export type AudioSegment = {
  /** `question_groups.id` — dùng để biết hiện nhóm câu nào. */
  groupId: string
  part: number
  orderIndex: number
  /** Đường dẫn TƯƠNG ĐỐI kèm token signed — ghép base URL bằng `mediaUrl()`. */
  path: string
  durationSeconds: number
}

export type AudioPosition = {
  /** Index trong mảng đã sắp thứ tự phát (0-based). */
  index: number
  /** Giây trong đoạn đó. */
  offsetInSegment: number
}

/**
 * Vị trí phát ứng với `totalOffset`.
 *
 * `null` = đã qua hết audio (offset ≥ tổng độ dài) → không còn gì để phát, client
 * chuyển sang Reading. Trả `null` thay vì kẹp về đoạn cuối là có chủ đích: "hết audio"
 * và "đang ở cuối đoạn cuối" là hai trạng thái khác nhau, và gộp lại thì màn hình sẽ
 * phát lặp mấy giây cuối mãi.
 */
export function positionAt(segments: AudioSegment[], totalOffset: number): AudioPosition | null {
  if (segments.length === 0) return null

  let remaining = Math.max(0, Math.floor(totalOffset))

  for (let index = 0; index < segments.length; index++) {
    const duration = segments[index].durationSeconds
    // `<` không phải `<=`: offset đúng bằng độ dài đoạn nghĩa là đoạn đó ĐÃ HẾT, vị
    // trí thuộc đoạn kế tiếp (giây 0). Dùng `<=` là kẹt ở giây cuối mỗi đoạn.
    if (remaining < duration) return { index, offsetInSegment: remaining }
    remaining -= duration
  }

  return null
}

/** Tổng độ dài audio. Dùng để biết offset đã vượt hết chưa. */
export const totalDuration = (segments: AudioSegment[]): number =>
  segments.reduce((sum, s) => sum + s.durationSeconds, 0)

/**
 * Thứ tự phát: theo `part`, rồi theo `order_index` TRONG part.
 *
 * Server đã `.order('part').order('order_index')`, nhưng thứ tự phát là ràng buộc mà
 * SAI thì học sinh nghe câu 45 trước câu 3 — không được dựa vào một bất biến không
 * cưỡng chế ở phía nhận. Sắp lại ở đây rẻ và chặn hẳn loại lỗi đó.
 */
export const inPlayOrder = (segments: AudioSegment[]): AudioSegment[] =>
  [...segments].sort((x, y) => x.part - y.part || x.orderIndex - y.orderIndex)
