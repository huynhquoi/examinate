import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'

export class SilenceDetectError extends Error {}

export type { Silence } from '../../../src/lib/audio-cut/cue-sheet.ts'
import type { Silence } from '../../../src/lib/audio-cut/cue-sheet.ts'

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
      out.push({ start: Math.max(0, pendingStart), end, duration })
      pendingStart = null
    }
  }
  return out
}
