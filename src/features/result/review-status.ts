import type { ReviewQuestion } from './result-types'

export type ReviewStatus = 'correct' | 'wrong' | 'late' | 'blank'

export function reviewStatus(q: ReviewQuestion): ReviewStatus {
  if (q.isCorrect === true) return 'correct'
  if (q.selected === null) return 'blank'
  if (q.isCorrect === null) return 'late'
  return 'wrong'
}
