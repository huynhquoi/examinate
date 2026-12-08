import type { Silence } from './cue-sheet.ts'

export const DEFAULT_MERGE_SPEECH_SECONDS = 2.5

export function mergeSplitSilences(
  silences: Silence[],
  maxSpeechSeconds: number = DEFAULT_MERGE_SPEECH_SECONDS,
): Silence[] {
  const out: Silence[] = []
  for (const s of silences) {
    const last = out[out.length - 1]
    if (last !== undefined && s.start - last.end < maxSpeechSeconds) {
      out[out.length - 1] = { start: last.start, end: s.end, duration: s.end - last.start }
    } else {
      out.push({ ...s })
    }
  }
  return out
}
