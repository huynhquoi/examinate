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
import { useCallback, useRef, useState } from 'react'
import type { CueRow, ListeningGroup } from '@/lib/audio-cut/cue-sheet'
import { FINE_SILENCE_SECONDS, proposeCues } from '@/lib/audio-cut/propose-cues'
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
  /** Mốc câu 1 đang dùng — hiện lên UI để GV sửa. */
  startSeconds: number
  pauseCount: number
}

/**
 * Giữ lại kết quả GIẢI MÃ + DÒ của băng hiện tại.
 *
 * Sửa mốc "câu 1 bắt đầu từ" rồi cắt lại thì chỉ cần tính lại biên và lát lại — giải mã
 * một băng 45 phút mất cả chục giây, làm lại mỗi lần sửa mốc là bắt GV chờ vô ích.
 */
type LoadedTape = {
  bytes: Uint8Array
  frames: ReturnType<typeof parseMp3Frames>
  silences: ReturnType<typeof detectSilencesInPcm>
  /** Dò lần hai ở ngưỡng mịn — CHỈ để tìm mốc câu 1 (xem `firstFileStart`). */
  fineSilences: ReturnType<typeof detectSilencesInPcm>
  tapeSeconds: number
  names: string[]
}

export function useTapeCutter(groups: ListeningGroup[] | undefined) {
  const [stage, setStage] = useState<CutStage>({ kind: 'idle' })
  const [outcome, setOutcome] = useState<CutOutcome | null>(null)
  const [error, setError] = useState<string | null>(null)
  const loaded = useRef<LoadedTape | null>(null)

  const reset = useCallback(() => {
    setOutcome((prev) => {
      prev?.pieces.forEach((p) => URL.revokeObjectURL(p.previewUrl))
      return null
    })
    setError(null)
    setStage({ kind: 'idle' })
  }, [])

  /** Tính biên rồi lát — dùng cho cả lần đầu và mỗi lần GV sửa mốc. */
  const sliceWith = useCallback(
    async (tape: LoadedTape, startOverride: number | undefined) => {
      if (groups === undefined) return
      const proposal = proposeCues(
        tape.names,
        groups,
        tape.silences,
        tape.tapeSeconds,
        startOverride,
        tape.fineSilences,
      )
      const issues = validateCueSheet(proposal.cues, tape.names, tape.tapeSeconds).map((i) =>
        i.row === null ? i.message : `dòng ${i.row}: ${i.message}`,
      )

      setStage({ kind: 'slicing', done: 0, total: proposal.cues.length })
      const pieces: CutPiece[] = []
      for (const [i, cue] of proposal.cues.entries()) {
        const { blob, seconds } = sliceMp3(tape.bytes, tape.frames, cue.startSeconds, cue.endSeconds)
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

      setOutcome((prev) => {
        prev?.pieces.forEach((x) => URL.revokeObjectURL(x.previewUrl))
        return {
          pieces,
          method: proposal.method,
          note: proposal.note,
          issues,
          startSeconds: proposal.startSeconds,
          pauseCount: proposal.pauseCount,
        }
      })
    },
    [groups],
  )

  const cut = useCallback(
    async (tape: File) => {
      if (groups === undefined) {
        setError('Chọn file Excel trước — tên 54 file lấy từ cột audio_file trong đó.')
        return
      }
      reset()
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
        // Lần hai trên CÙNG mảng PCM đã giải mã — chỉ là một lượt quét mảng, không
        // giải mã lại. Ngưỡng mịn để thấy khe hở ~1.3s ngay trước câu 1.
        const fineSilences = detectSilencesInPcm(
          decoded.samples,
          decoded.sampleRate,
          undefined,
          FINE_SILENCE_SECONDS,
        )

        loaded.current = { bytes, frames, silences, fineSilences, tapeSeconds, names }
        await sliceWith(loaded.current, undefined)
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      } finally {
        setStage({ kind: 'idle' })
      }
    },
    [groups, reset, sliceWith],
  )

  /** Cắt lại với mốc câu 1 do GV đặt. Không giải mã lại băng. */
  const recutFrom = useCallback(
    async (startSeconds: number) => {
      const tape = loaded.current
      if (tape === null) return
      setError(null)
      try {
        await sliceWith(tape, startSeconds)
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      } finally {
        setStage({ kind: 'idle' })
      }
    },
    [sliceWith],
  )

  return { stage, outcome, error, cut, recutFrom, reset }
}
