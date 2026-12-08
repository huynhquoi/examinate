import { spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { probeAudioDurationSeconds } from '../exam-import/probe-audio-duration.ts'
import type { CueRow } from '../../../src/lib/audio-cut/cue-sheet.ts'
import { formatTimecode } from '../../../src/lib/audio-cut/cue-sheet.ts'

export class CutError extends Error {}

export type CutResult = {
  file: string
  actualSeconds: number
  wantedSeconds: number
}

const DRIFT_TOLERANCE_SECONDS = 1.5

export function cutSegments(
  sourcePath: string,
  cues: CueRow[],
  outDir: string,
  onProgress?: (done: number, total: number, file: string) => void,
): CutResult[] {
  mkdirSync(outDir, { recursive: true })
  const results: CutResult[] = []

  cues.forEach((cue, i) => {
    const outPath = join(outDir, cue.file)
    const wanted = cue.endSeconds - cue.startSeconds

    const res = spawnSync(
      'ffmpeg',
      ['-v', 'error', '-y',
        '-ss', cue.startSeconds.toFixed(3),
        '-t', wanted.toFixed(3),
        '-i', sourcePath,
        '-ac', '1', '-b:a', '64k', outPath],
      { encoding: 'utf8' },
    )
    if (res.error) {
      throw new CutError(`Không chạy được ffmpeg: ${res.error.message}`)
    }
    if (res.status !== 0) {
      throw new CutError(
        `Cắt "${cue.file}" thất bại (${formatTimecode(cue.startSeconds)} → ` +
          `${formatTimecode(cue.endSeconds)}):\n  ${(res.stderr ?? '').trim().split('\n')[0]}`,
      )
    }

    results.push({ file: cue.file, actualSeconds: probeAudioDurationSeconds(outPath), wantedSeconds: wanted })
    onProgress?.(i + 1, cues.length, cue.file)
  })

  return results
}

export function driftedSegments(results: CutResult[]): CutResult[] {
  return results.filter(
    (r) => Math.abs(r.actualSeconds - r.wantedSeconds) > DRIFT_TOLERANCE_SECONDS,
  )
}
