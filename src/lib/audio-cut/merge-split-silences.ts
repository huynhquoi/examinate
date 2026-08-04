/**
 * Gộp những khoảng nghỉ bị một mẩu tiếng nói cực ngắn chẻ đôi. HÀM THUẦN.
 *
 * ─── BĂNG THẬT DẠY ĐIỀU NÀY ───────────────────────────────────────────────
 *
 * Trên băng ETS thật (đo trực tiếp, `Test_01.mp3` 45:53), Part 1 có 6 câu nhưng dò ra
 * 8 khoảng lặng. Hai cái thừa nằm ở đây:
 *
 *   nghỉ 5.0s  →  nói 1.6s ("Number 2.")  →  nghỉ 5.0s  →  nói 22s (câu tiếp)
 *
 * Băng xướng số câu GIỮA khoảng nghỉ, nên một khoảng nghỉ trả lời bị tách thành hai.
 * Phép đếm (`propose-cues.ts`) dựa vào "đúng 100 khoảng nghỉ = 100 câu", nên mỗi lần
 * bị chẻ là một lần lệch — và đủ nhiều thì rơi hẳn về phỏng đoán.
 *
 * ─── VÌ SAO NGƯỠNG NÀY AN TOÀN ────────────────────────────────────────────
 *
 * Mẩu xướng số dài 1.6–1.8s. Còn một CÂU thật, kể cả câu ngắn nhất, cũng cần nhiều
 * hơn: Part 3/4 đọc câu hỏi mất ~4s, Part 2 mất 14–17s, Part 1 mất ~22s. Khoảng cách
 * giữa hai loại rất rộng, nên 2.5s nằm giữa mà không sát bên nào.
 *
 * Đã đo trên băng thật: gộp ở 2s, 2.5s và 3s đều cho CÙNG kết quả 101 khoảng nghỉ —
 * kết quả không nhạy với ngưỡng, đúng dấu hiệu của một luật đặt đúng chỗ.
 */
import type { Silence } from './cue-sheet.ts'

/**
 * Mẩu tiếng nói ngắn hơn mức này thì hai khoảng lặng hai bên là MỘT khoảng nghỉ.
 *
 * Câu ngắn nhất trên băng (Part 3/4 đọc câu hỏi) mất ~4s, nên còn dư biên.
 */
export const DEFAULT_MERGE_SPEECH_SECONDS = 2.5

export function mergeSplitSilences(
  silences: Silence[],
  maxSpeechSeconds: number = DEFAULT_MERGE_SPEECH_SECONDS,
): Silence[] {
  const out: Silence[] = []
  for (const s of silences) {
    const last = out[out.length - 1]
    if (last !== undefined && s.start - last.end < maxSpeechSeconds) {
      // Nuốt cả mẩu nói vào giữa: khoảng nghỉ trả lời thật chạy từ đầu cái trước tới
      // cuối cái sau, và mốc cắt là CUỐI của cả khối (§6).
      out[out.length - 1] = { start: last.start, end: s.end, duration: s.end - last.start }
    } else {
      out.push({ ...s })
    }
  }
  return out
}
