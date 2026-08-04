/**
 * Cắt file audio dài thành từng đoạn theo mốc, rồi TỰ KIỂM lại kết quả.
 *
 * ─── RE-ENCODE, KHÔNG PHẢI COPY STREAM ────────────────────────────────────
 *
 * `-c copy` nhanh hơn nhiều nhưng chỉ cắt được ở biên keyframe, nên mốc thực tế lệch
 * khỏi mốc yêu cầu tới cả giây — và §6 dựng timeline bằng phép CỘNG DỒN độ dài, nên
 * mỗi giây lệch dồn sang mọi đoạn sau. Re-encode cho mốc chính xác mẫu.
 *
 * Mono 64kbps đúng §6: ~21 MB cho cả đề, thừa sức cho speech.
 */
import { spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { probeAudioDurationSeconds } from '../exam-import/probe-audio-duration.ts'
import type { CueRow } from '../../../src/lib/audio-cut/cue-sheet.ts'
import { formatTimecode } from '../../../src/lib/audio-cut/cue-sheet.ts'

export class CutError extends Error {}

export type CutResult = {
  file: string
  /** Độ dài thật sau khi cắt, đo bằng ffprobe — KHÔNG phải mốc yêu cầu. */
  actualSeconds: number
  /** Độ dài theo mốc trong cue sheet. */
  wantedSeconds: number
}

/** Lệch quá mức này giữa mốc yêu cầu và độ dài thật là dấu hiệu ffmpeg cắt sai. */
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

    // `-ss` TRƯỚC `-i` để ffmpeg nhảy nhanh, `-t` là độ dài chứ không phải mốc cuối.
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

    // Đo lại bằng ffprobe. Mốc yêu cầu là ý ĐỊNH; độ dài thật là thứ importer sẽ ghi
    // vào `audio_duration_seconds` và timeline sẽ cộng dồn. Hai số này phải khớp.
    results.push({ file: cue.file, actualSeconds: probeAudioDurationSeconds(outPath), wantedSeconds: wanted })
    onProgress?.(i + 1, cues.length, cue.file)
  })

  return results
}

/** Đoạn nào có độ dài thật lệch khỏi mốc quá ngưỡng. */
export function driftedSegments(results: CutResult[]): CutResult[] {
  return results.filter(
    (r) => Math.abs(r.actualSeconds - r.wantedSeconds) > DRIFT_TOLERANCE_SECONDS,
  )
}
