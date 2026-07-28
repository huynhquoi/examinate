/**
 * Trích độ dài audio bằng ffprobe.
 *
 * Vì sao bắt buộc, không phải tuỳ chọn: phase 07 resume audio theo wall-clock
 * server. Muốn biết "reload xong đang ở Part mấy, giây thứ mấy" thì phải có độ
 * dài từng part. Không có nó thì học sinh reload giữa Part 3 sẽ về đầu Part 1.
 *
 * Trích lúc import (một lần) chứ không lúc thi — đọc metadata file 5 MB không
 * phải việc làm trong lúc 30 học sinh đang chờ.
 */
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'

export class AudioProbeError extends Error {}

/** Độ dài file audio, làm tròn lên giây. */
export function probeAudioDurationSeconds(filePath: string): number {
  if (!existsSync(filePath)) {
    throw new AudioProbeError(`Không thấy file audio: ${filePath}`)
  }

  let raw: string
  try {
    raw = execFileSync(
      'ffprobe',
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', filePath],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    )
  } catch (err) {
    throw new AudioProbeError(
      `ffprobe thất bại với "${filePath}". Đã cài ffmpeg chưa? (brew install ffmpeg)\n` +
        `  ${err instanceof Error ? err.message.split('\n')[0] : String(err)}`,
    )
  }

  const seconds = Number(raw.trim())
  if (!Number.isFinite(seconds) || seconds <= 0) {
    throw new AudioProbeError(
      `ffprobe trả độ dài không hợp lệ cho "${filePath}": "${raw.trim()}". File có hỏng không?`,
    )
  }

  // Làm tròn LÊN: thà deadline dài hơn thực tế 1 giây, còn hơn cắt mất đoạn cuối.
  return Math.ceil(seconds)
}

/** ffprobe có sẵn trên máy không — kiểm sớm để báo lỗi rõ ràng. */
export function isFfprobeAvailable(): boolean {
  try {
    execFileSync('ffprobe', ['-version'], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}
