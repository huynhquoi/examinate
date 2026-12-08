import type { Silence } from '@/lib/audio-cut/cue-sheet'

export const DEFAULT_NOISE_DB = -50
export const DEFAULT_MIN_SILENCE_SECONDS = 3
const WINDOW_SECONDS = 0.02

export function detectSilencesInPcm(
  samples: Float32Array,
  sampleRate: number,
  noiseDb: number = DEFAULT_NOISE_DB,
  minSilenceSeconds: number = DEFAULT_MIN_SILENCE_SECONDS,
): Silence[] {
  if (sampleRate <= 0) return []

  const threshold = 10 ** (noiseDb / 20)
  const windowSize = Math.max(1, Math.round(sampleRate * WINDOW_SECONDS))
  const out: Silence[] = []

  let quietFrom: number | null = null

  const closeIfLongEnough = (endSample: number) => {
    if (quietFrom === null) return
    const start = quietFrom / sampleRate
    const end = endSample / sampleRate
    if (end - start >= minSilenceSeconds) out.push({ start, end, duration: end - start })
    quietFrom = null
  }

  for (let i = 0; i < samples.length; i += windowSize) {
    const n = Math.min(windowSize, samples.length - i)
    let sum = 0
    for (let k = 0; k < n; k++) sum += samples[i + k] * samples[i + k]
    const rms = Math.sqrt(sum / n)

    if (rms < threshold) {
      if (quietFrom === null) quietFrom = i
    } else {
      closeIfLongEnough(i)
    }
  }
  // Close a trailing silence at end of file so a tape ending in silence still counts every cue.
  closeIfLongEnough(samples.length)

  return out
}
