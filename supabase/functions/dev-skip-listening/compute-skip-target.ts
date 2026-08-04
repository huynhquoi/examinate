/**
 * Bỏ qua tới đâu — tính bằng OFFSET ĐÍCH, không phải bằng mốc thời gian. HÀM THUẦN.
 *
 * ─── VÌ SAO QUY VỀ OFFSET ─────────────────────────────────────────────────
 *
 * `attempt-state` tính `offset = clamp(elapsed - stall_credit, 0, listeningSeconds)`.
 * Nên "muốn offset thành X" là một phép trừ ngược: `listening_started_at = now − X −
 * stall_credit`. Diễn đạt cả hai chế độ bằng cùng một đại lượng thì chỉ có MỘT công
 * thức đổi sang mốc thời gian, thay vì hai chỗ tự trừ tự cộng.
 *
 * ─── DÙNG CHUNG `positionAt` VỚI CLIENT ───────────────────────────────────
 *
 * Không tự viết lại phép cộng dồn độ dài: `listening-timeline.ts` đã có, và client dùng
 * chính nó để biết đang phát đoạn nào. Hai bản của cùng phép tính là mở đường cho lối
 * tắt nhảy sang đoạn khác với đoạn màn hình đang hiện.
 */
import {
  inPlayOrder,
  positionAt,
  type AudioSegment,
} from '../../../src/features/exam/audio/listening-timeline.ts'

export type SkipMode = 'all' | 'segment'

export type SkipInput = {
  segments: AudioSegment[]
  /** Offset hiện tại, đúng như `attempt-state` tính. */
  offsetSeconds: number
  /** `effectiveListeningSeconds(exam)` — trần của offset. */
  listeningSeconds: number
}

/**
 * Offset đích, hoặc `null` nếu không còn gì để bỏ qua.
 *
 * `all` → vượt QUÁ trần 2 giây, để `attempt-state` thấy hạn Nghe đã qua.
 *
 * `segment` → đầu đoạn kế tiếp, cộng 1 giây cho chắc là đã sang hẳn. Cộng 0 thì rơi
 * đúng biên, và `positionAt` dùng `<` nên biên thuộc đoạn sau — đúng, nhưng sát quá:
 * một giây trôi giữa lúc tính và lúc ghi DB là lệch lại về đoạn cũ.
 */
export function computeSkipTargetOffset(mode: SkipMode, input: SkipInput): number | null {
  if (mode === 'all') return input.listeningSeconds + 2

  const ordered = inPlayOrder(input.segments)
  const pos = positionAt(ordered, input.offsetSeconds)
  // Đã qua hết audio → không còn đoạn nào để bỏ qua.
  if (pos === null) return null

  const remaining = ordered[pos.index].durationSeconds - pos.offsetInSegment
  return input.offsetSeconds + remaining + 1
}
