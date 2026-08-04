/**
 * Cắt một băng Listening dài thành 54 file, ngay trong browser.
 *
 * Bốn bước: giải mã (để dò) → dò khoảng nghỉ → suy ra mốc → lát frame MP3.
 *
 * Thuật toán tìm mốc là ĐÚNG BẢN mà CLI dùng (`@/lib/audio-cut/propose-cues`), không
 * phải bản thứ hai: biên = khoảng nghỉ sau câu cuối mỗi nhóm, suy từ `PART_SPEC`. Hai
 * bản song song thì bản ít người chạy sẽ trôi, và mốc lệch là lỗi im lặng.
 *
 * GV nghe lại rồi bấm đồng ý — không có file nào lên bucket trước bước đó.
 */
import { useCallback, useState } from 'react'
import type { CueRow, ListeningGroup } from '@/lib/audio-cut/cue-sheet'
import { proposeCues } from '@/lib/audio-cut/propose-cues'
import { validateCueSheet } from '@/lib/audio-cut/validate-cue-sheet'
import { expectedAudioFiles } from '@/lib/audio-cut/propose-cues'
import { decodeForDetection } from './decode-for-detection'
import { detectSilencesInPcm } from './detect-silences-in-pcm'
import { parseMp3Frames, sliceMp3, totalSeconds } from './slice-mp3'

export type CutPiece = {
  cue: CueRow
  file: File
  /** Độ dài THẬT của đoạn đã lát, theo frame — không phải mốc yêu cầu. */
  seconds: number
  /** URL tạm để nghe thử. Huỷ khi cắt lại. */
  previewUrl: string
}

export type CutStage =
  | { kind: 'idle' }
  | { kind: 'decoding' }
  | { kind: 'detecting' }
  | { kind: 'slicing'; done: number; total: number }

export type CutOutcome = {
  pieces: CutPiece[]
  method: 'counted' | 'guessed'
  note: string
  issues: string[]
}

export function useTapeCutter(groups: ListeningGroup[] | undefined) {
  const [stage, setStage] = useState<CutStage>({ kind: 'idle' })
  const [outcome, setOutcome] = useState<CutOutcome | null>(null)
  const [error, setError] = useState<string | null>(null)

  const reset = useCallback(() => {
    setOutcome((prev) => {
      prev?.pieces.forEach((p) => URL.revokeObjectURL(p.previewUrl))
      return null
    })
    setError(null)
    setStage({ kind: 'idle' })
  }, [])

  const cut = useCallback(
    async (tape: File) => {
      if (groups === undefined) {
        setError('Chọn file Excel trước — tên 54 file lấy từ cột audio_file trong đó.')
        return
      }
      reset()
      setError(null)
      try {
        const names = expectedAudioFiles(groups)
        const bytes = new Uint8Array(await tape.arrayBuffer())

        // Frame trước: nếu không phải MP3 thì dừng ngay, chưa tốn công giải mã.
        const frames = parseMp3Frames(bytes)
        const tapeSeconds = totalSeconds(frames)

        setStage({ kind: 'decoding' })
        // `slice()` để `decodeAudioData` không lấy mất buffer đang giữ bytes gốc.
        const decoded = await decodeForDetection(bytes.slice().buffer)

        setStage({ kind: 'detecting' })
        const silences = detectSilencesInPcm(decoded.samples, decoded.sampleRate)
        const proposal = proposeCues(names, groups, silences, tapeSeconds)

        const issues = validateCueSheet(proposal.cues, names, tapeSeconds).map((i) =>
          i.row === null ? i.message : `dòng ${i.row}: ${i.message}`,
        )

        setStage({ kind: 'slicing', done: 0, total: proposal.cues.length })
        const pieces: CutPiece[] = []
        for (const [i, cue] of proposal.cues.entries()) {
          const { blob, seconds } = sliceMp3(bytes, frames, cue.startSeconds, cue.endSeconds)
          pieces.push({
            cue,
            seconds,
            file: new File([blob], cue.file, { type: 'audio/mpeg' }),
            previewUrl: URL.createObjectURL(blob),
          })
          setStage({ kind: 'slicing', done: i + 1, total: proposal.cues.length })
          // Nhường main thread mỗi 8 đoạn để thanh tiến độ còn vẽ được.
          if (i % 8 === 7) await new Promise((r) => setTimeout(r, 0))
        }

        setOutcome({ pieces, method: proposal.method, note: proposal.note, issues })
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      } finally {
        setStage({ kind: 'idle' })
      }
    },
    [groups, reset],
  )

  return { stage, outcome, error, cut, reset }
}
