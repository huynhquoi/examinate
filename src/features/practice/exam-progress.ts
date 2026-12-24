import type { PracticeAttemptRow } from './practice-types'

export function attemptScoreText({ scope, total_score, raw_correct, raw_total }: PracticeAttemptRow): string {
  return scope === 'full' && total_score !== null
    ? `${total_score} điểm`
    : `${raw_correct ?? 0}/${raw_total ?? 0} đúng`
}

export const attemptScopeLabel = (scope: string, parts: number[] | null): string =>
  scope === 'full' ? 'Full test' : `Part ${(parts ?? []).join(', ')}`
