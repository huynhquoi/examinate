import { buildPracticeDoSearch } from '../features/practice/practice-step-params'

export type AssignmentTarget = {
  kind: 'exam' | 'vocab_book'
  targetId: string
  parts: number[] | null
}

// Never /do: opening that page starts the 120-minute clock.
export function assignmentPath({ kind, targetId, parts }: AssignmentTarget): string {
  if (kind === 'vocab_book') return `/vocab/books/${targetId}`
  return parts === null ? `/practice/${targetId}` : `/practice/${targetId}/setup${buildPracticeDoSearch(parts, null)}`
}
