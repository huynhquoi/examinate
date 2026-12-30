import type { StatsPart, WrongRow } from '../stats/use-practice-stats-filtered'
import { MIN_ANSWERED, toPercent } from '../stats/stats-schema'

export const MIN_QUESTION_ANSWERS = 10

export type WeakPart = { part: number; percent: number }

export function weakestParts(parts: readonly StatsPart[]): WeakPart[] {
  return parts
    .filter((p) => p.answered >= MIN_ANSWERED)
    .map((p) => ({ part: p.part, percent: toPercent(p.correct, p.answered) }))
    .sort((a, b) => a.percent - b.percent || a.part - b.part)
    .slice(0, 2)
}

// The RPC already returns the most missed question first.
export const mostMissed = (rows: readonly WrongRow[]) => rows.find((r) => r.wrong > 0) ?? null
