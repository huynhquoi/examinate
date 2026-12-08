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
  seconds: number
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
  startSeconds: number
  pauseCount: number
}

type LoadedTape = {
  bytes: Uint8Array
  frames: ReturnType<typeof parseMp3Frames>
  silences: ReturnType<typeof detectSilencesInPcm>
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
        // Yield to the main thread every 8 slices so the progress bar can repaint.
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

        const frames = parseMp3Frames(bytes)
        const tapeSeconds = totalSeconds(frames)

        setStage({ kind: 'decoding' })
        // Pass a copy because decodeAudioData detaches the buffer holding the original bytes.
        const decoded = await decodeForDetection(bytes.slice().buffer)

        setStage({ kind: 'detecting' })
        const silences = detectSilencesInPcm(decoded.samples, decoded.sampleRate)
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
