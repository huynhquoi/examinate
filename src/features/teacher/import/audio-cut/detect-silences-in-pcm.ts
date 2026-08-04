/**
 * Dò khoảng lặng trực tiếp trên mẫu PCM đã giải mã. HÀM THUẦN — test được mà không
 * cần browser.
 *
 * ─── VÌ SAO KHÔNG DÙNG LẠI BẢN FFMPEG ─────────────────────────────────────
 *
 * Browser không có ffmpeg. Nhưng đổi lại nó có thứ tốt hơn: mẫu PCM thô. Bản CLI phải
 * bóc chuỗi từ log `silencedetect`; ở đây tính thẳng biên độ, không có gì để phân tích
 * cú pháp và không có gì để hiểu sai.
 *
 * Cả hai trả về cùng kiểu `Silence`, nên cùng một `proposeCues` xử lý được — thuật
 * toán tìm biên chỉ có MỘT bản.
 *
 * ─── RMS THEO CỬA SỔ, KHÔNG PHẢI TỪNG MẪU ────────────────────────────────
 *
 * Xét từng mẫu thì một mẫu 0 giữa lúc đang nói cũng thành "im lặng". RMS trên cửa sổ
 * 20ms cho ra đường bao năng lượng — đúng thứ tai người nghe là to hay nhỏ.
 */
import type { Silence } from '@/lib/audio-cut/cue-sheet'

/** −50 dB so với biên độ đầy. Cùng ngưỡng bản CLI dùng, để hai bên ra cùng kết quả. */
export const DEFAULT_NOISE_DB = -50
/** Xem `detect-silences.ts` (bản CLI) về lý do 3 giây. */
export const DEFAULT_MIN_SILENCE_SECONDS = 3
const WINDOW_SECONDS = 0.02

export function detectSilencesInPcm(
  samples: Float32Array,
  sampleRate: number,
  noiseDb: number = DEFAULT_NOISE_DB,
  minSilenceSeconds: number = DEFAULT_MIN_SILENCE_SECONDS,
): Silence[] {
  if (sampleRate <= 0) return []

  const threshold = 10 ** (noiseDb / 20)
  const windowSize = Math.max(1, Math.round(sampleRate * WINDOW_SECONDS))
  const out: Silence[] = []

  let quietFrom: number | null = null

  const closeIfLongEnough = (endSample: number) => {
    if (quietFrom === null) return
    const start = quietFrom / sampleRate
    const end = endSample / sampleRate
    if (end - start >= minSilenceSeconds) out.push({ start, end, duration: end - start })
    quietFrom = null
  }

  for (let i = 0; i < samples.length; i += windowSize) {
    const n = Math.min(windowSize, samples.length - i)
    let sum = 0
    for (let k = 0; k < n; k++) sum += samples[i + k] * samples[i + k]
    const rms = Math.sqrt(sum / n)

    if (rms < threshold) {
      if (quietFrom === null) quietFrom = i
    } else {
      closeIfLongEnough(i)
    }
  }
  /**
   * Khoảng lặng chạy tới hết file VẪN được tính.
   *
   * Bản ffmpeg thì KHÔNG in `silence_end` cho trường hợp này, nên băng kết thúc bằng
   * khoảng lặng sẽ đếm ra 99 thay vì 100 — và phép suy ra biên từ cấu trúc sụp theo.
   * Ở đây đóng nó lại, nên băng không có câu kết vẫn đếm đúng.
   */
  closeIfLongEnough(samples.length)

  return out
}
