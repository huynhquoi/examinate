import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'

export class AudioProbeError extends Error {}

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

  // Round UP so the listening timeline never cuts the end of a clip.
  return Math.ceil(seconds)
}

export function isFfprobeAvailable(): boolean {
  try {
    execFileSync('ffprobe', ['-version'], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}
