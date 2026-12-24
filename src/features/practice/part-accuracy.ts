import type { ExamPartStats } from './practice-history-types'

export type PartAccuracyRow = {
  part: number
  correct: number
  total: number
  percent: number | null
  tone: 'listening' | 'reading'
}

export type PartAccuracy = { rows: PartAccuracyRow[]; weakest: PartAccuracyRow | null }

const MIN_PARTS_FOR_WEAKEST = 2

// Parts in stats but not in examParts are still shown (data wins over the exam's current shape).
export function buildPartAccuracy(
  examParts: readonly number[],
  stats: ExamPartStats | null,
): PartAccuracy {
  const byPart = new Map((stats?.parts ?? []).map((p) => [p.part, p]))
  const parts = [...new Set([...examParts, ...byPart.keys()])].sort((a, b) => a - b)

  const rows = parts.map((part): PartAccuracyRow => {
    const stat = byPart.get(part)
    const correct = stat?.correct ?? 0
    const total = stat?.total ?? 0
    return {
      part,
      correct,
      total,
      percent: total > 0 ? Math.round((correct / total) * 100) : null,
      tone: part <= 4 ? 'listening' : 'reading',
    }
  })

  const practiced = rows.filter((r) => r.percent !== null)
  if (practiced.length < MIN_PARTS_FOR_WEAKEST) return { rows, weakest: null }

  // Compare raw ratios so rounding cannot reorder; rows are ascending so ties keep the lower Part.
  const weakest = practiced.reduce((low, r) =>
    r.correct * low.total < low.correct * r.total ? r : low,
  )
  return { rows, weakest }
}
