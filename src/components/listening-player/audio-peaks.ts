export const PEAK_BUCKETS = 240

// Loudness (RMS) of each of `buckets` equal slices: speech rises and falls instead of pinning at full scale.
export function computePeaks(samples: Float32Array, buckets = PEAK_BUCKETS): number[] {
  const n = Math.min(buckets, samples.length)
  const out: number[] = []
  for (let b = 0; b < n; b++) {
    const start = Math.floor((b * samples.length) / n)
    const end = Math.floor(((b + 1) * samples.length) / n)
    let sum = 0
    for (let i = start; i < end; i++) sum += samples[i] * samples[i]
    out.push(Math.sqrt(sum / (end - start)))
  }
  return out
}

// Resample to `count` bars (mean per slice), scaled 0..1 against the loudest bar.
export function barHeights(peaks: readonly number[], count: number): number[] {
  if (peaks.length === 0 || count <= 0) return []
  const bars: number[] = []
  for (let b = 0; b < count; b++) {
    const start = Math.floor((b * peaks.length) / count)
    const end = Math.max(start + 1, Math.floor(((b + 1) * peaks.length) / count))
    let sum = 0
    for (let i = start; i < end; i++) sum += peaks[i]
    bars.push(sum / (end - start))
  }
  const top = Math.max(...bars)
  return top > 0 ? bars.map((v) => v / top) : bars.map(() => 0)
}
