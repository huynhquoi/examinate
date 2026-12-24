import type { PracticeAttemptRow } from './practice-types'

export type ExamProgress = { last: PracticeAttemptRow | null; inProgress: boolean }

// Rows arrive newest-submitted first (capped at 200 server-side), so the first submitted row per exam is the latest.
export function summarizeExamProgress(attempts: PracticeAttemptRow[]): Map<string, ExamProgress> {
  const map = new Map<string, ExamProgress>()
  for (const a of attempts) {
    const prev = map.get(a.exam_id) ?? { last: null, inProgress: false }
    if (a.submitted_at === null) prev.inProgress = true
    else if (prev.last === null) prev.last = a
    map.set(a.exam_id, prev)
  }
  return map
}

export function attemptScoreText({ scope, total_score, raw_correct, raw_total }: PracticeAttemptRow): string {
  return scope === 'full' && total_score !== null
    ? `${total_score} điểm`
    : `${raw_correct ?? 0}/${raw_total ?? 0} đúng`
}

export const attemptScopeLabel = (scope: string, parts: number[] | null): string =>
  scope === 'full' ? 'Full test' : `Part ${(parts ?? []).join(', ')}`

export function describeExamProgress(p: ExamProgress | undefined): { text: string; tone: 'done' | 'doing' | 'none' } {
  if (p?.last) return { text: `Gần nhất: ${attemptScoreText(p.last)}`, tone: 'done' }
  if (p?.inProgress) return { text: 'Đang làm dở', tone: 'doing' }
  return { text: 'Chưa làm', tone: 'none' }
}
