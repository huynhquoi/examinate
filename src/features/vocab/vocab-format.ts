import type { VocabCard, VocabStatus } from './vocab-types'

export const STATUS_LABEL: Record<VocabStatus, string> = {
  due: 'Đến hạn ôn',
  learning: 'Đang học',
  remembered: 'Đã ghi nhớ',
}

const DAY_MS = 86_400_000
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()

// Calendar days between today and the due date, in the browser's timezone (<= 0 means today or overdue).
export function daysUntilDue(dueAt: string, now: Date = new Date()): number {
  return Math.round((startOfDay(new Date(dueAt)) - startOfDay(now)) / DAY_MS)
}

export function nextReviewLabel(card: Pick<VocabCard, 'dueAt' | 'status'>, now: Date = new Date()): string {
  const days = card.status === 'due' ? 0 : daysUntilDue(card.dueAt, now)
  if (days <= 0) return 'Hôm nay'
  if (days < 60) return `Sau ${days} ngày`
  return `Sau ${Math.round(days / 30)} tháng`
}

export function intervalLabel(card: Pick<VocabCard, 'scheduledDays' | 'reps'>): string {
  if (card.scheduledDays >= 1) return `${card.scheduledDays} ngày`
  return card.reps > 0 ? '< 1 ngày' : '—'
}

// FSRS difficulty runs 1..10; a never-reviewed card has none yet.
export function difficultyLevel(card: Pick<VocabCard, 'difficulty' | 'reps'>): 1 | 2 | 3 | null {
  if (card.reps === 0) return null
  return card.difficulty < 4 ? 1 : card.difficulty < 7 ? 2 : 3
}

export const rangeLabel = (page: number, pageSize: number, total: number): string =>
  total === 0 ? '0 từ' : `Hiển thị ${(page - 1) * pageSize + 1} – ${Math.min(page * pageSize, total)} trong ${total} từ`

export const sourceLink = (card: VocabCard): string | null =>
  card.sourceKind === 'manual' || card.examId === null || card.examHidden
    ? null
    : card.sourceKind === 'dictation'
      ? `/dictation/${card.examId}`
      : `/practice/${card.examId}`
