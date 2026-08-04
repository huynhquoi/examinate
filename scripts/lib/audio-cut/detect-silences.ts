/**
 * Dò khoảng lặng trong file audio bằng `ffmpeg silencedetect`.
 *
 * Chỉ ĐỌC, không sửa file. Kết quả dùng để ĐỀ XUẤT mốc cắt cho người xem lại —
 * không phải để cắt thẳng. Xem `build-cue-sheet.ts` về lý do.
 */
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'

export class SilenceDetectError extends Error {}

export type { Silence } from '../../../src/lib/audio-cut/cue-sheet.ts'
import type { Silence } from '../../../src/lib/audio-cut/cue-sheet.ts'

/**
 * `-50dB`: băng thi TOEIC là speech thu phòng, nền gần như im hẳn.
 *
 * `3s` là chỗ then chốt. Mục tiêu KHÔNG phải "tìm mọi khoảng lặng" mà là "tìm đúng
 * 100 khoảng nghỉ TRẢ LỜI" — có đúng 100 thì biên suy ra được từ cấu trúc thay vì
 * phải đoán (xem `propose-cues.ts`). Khoảng nghỉ trả lời thường 5–8 giây, còn chỗ
 * ngắt hơi giữa câu nói dưới 1 giây. Đặt 3s là nằm giữa hai loại đó.
 *
 * Ngưỡng 0.8s dò ra hàng trăm khoảng và làm phép đếm vô dụng.
 */
export const DEFAULT_NOISE_DB = -50
export const DEFAULT_MIN_SILENCE_SECONDS = 3

export function detectSilences(
  filePath: string,
  noiseDb: number = DEFAULT_NOISE_DB,
  minSeconds: number = DEFAULT_MIN_SILENCE_SECONDS,
): Silence[] {
  if (!existsSync(filePath)) {
    throw new SilenceDetectError(`Không thấy file audio: ${filePath}`)
  }

  /**
   * `spawnSync` chứ không `execFileSync`: silencedetect in ra STDERR còn ffmpeg thoát
   * với code 0, nên `execFileSync` (chỉ trả stdout) không thấy gì cả. Và truyền
   * tham số dạng mảng — không qua shell, nên tên file có dấu cách hay dấu tiếng Việt
   * không cần escape.
   */
  const res = spawnSync(
    'ffmpeg',
    ['-v', 'info', '-i', filePath,
      '-af', `silencedetect=noise=${noiseDb}dB:d=${minSeconds}`,
      '-f', 'null', '-'],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  )

  if (res.error) {
    throw new SilenceDetectError(
      `Không chạy được ffmpeg. Đã cài chưa? (brew install ffmpeg)\n  ${res.error.message}`,
    )
  }
  const log = `${res.stderr ?? ''}${res.stdout ?? ''}`
  if (res.status !== 0) {
    throw new SilenceDetectError(
      `ffmpeg lỗi khi đọc "${filePath}" (exit ${res.status}):\n` +
        `  ${log.split('\n').filter(Boolean).slice(-3).join('\n  ')}`,
    )
  }

  return parseSilenceLog(log)
}

/**
 * Bóc các dòng `silence_start` / `silence_end` từ log ffmpeg. HÀM THUẦN — test được
 * mà không cần ffmpeg.
 *
 * Dạng log:
 *   [silencedetect @ 0x...] silence_start: 12.3456
 *   [silencedetect @ 0x...] silence_end: 20.1 | silence_duration: 7.7544
 */
export function parseSilenceLog(log: string): Silence[] {
  const out: Silence[] = []
  let pendingStart: number | null = null

  for (const line of log.split('\n')) {
    const startMatch = line.match(/silence_start:\s*(-?[\d.]+)/)
    if (startMatch) {
      pendingStart = Number(startMatch[1])
      continue
    }
    const endMatch = line.match(/silence_end:\s*([\d.]+)/)
    if (endMatch && pendingStart !== null) {
      const end = Number(endMatch[1])
      const durMatch = line.match(/silence_duration:\s*([\d.]+)/)
      const duration = durMatch ? Number(durMatch[1]) : end - pendingStart
      // ffmpeg có thể báo `silence_start` âm ở đầu file — kẹp về 0.
      out.push({ start: Math.max(0, pendingStart), end, duration })
      pendingStart = null
    }
  }
  return out
}
