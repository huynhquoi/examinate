export type AudioSegment = {
  groupId: string
  part: number
  orderIndex: number
  path: string
  durationSeconds: number
}

export type AudioPosition = {
  index: number
  offsetInSegment: number
}

export function positionAt(segments: AudioSegment[], totalOffset: number): AudioPosition | null {
  if (segments.length === 0) return null

  let remaining = Math.max(0, Math.floor(totalOffset))

  for (let index = 0; index < segments.length; index++) {
    const duration = segments[index].durationSeconds
    if (remaining < duration) return { index, offsetInSegment: remaining }
    remaining -= duration
  }

  return null
}

export const segmentStart = (segments: AudioSegment[], index: number): number =>
  totalDuration(segments.slice(0, index))

// Never returns the segment that just ended: stored durations are rounded up, so the clock can still be inside it.
export function positionAfterEnded(
  segments: AudioSegment[],
  endedIndex: number,
  totalOffset: number,
): AudioPosition | null {
  const pos = positionAt(segments, totalOffset)
  if (pos === null || pos.index > endedIndex) return pos
  const index = endedIndex + 1
  return index < segments.length ? { index, offsetInSegment: 0 } : null
}

export const totalDuration = (segments: AudioSegment[]): number =>
  segments.reduce((sum, s) => sum + s.durationSeconds, 0)

export const inPlayOrder = (segments: AudioSegment[]): AudioSegment[] =>
  [...segments].sort((x, y) => x.part - y.part || x.orderIndex - y.orderIndex)
