import { UUID_PATTERN } from '../people/people-schema'
import type { TableSchema } from '../table/table-params'

export type AssignmentKind = 'exam' | 'vocab_book'
export type AssignmentStatus = 'done' | 'late' | 'pending' | 'overdue' | 'hidden'
export type AssignmentState = 'open' | 'closed'
export type AssignmentFilter = 'state' | 'class'

export const ASSIGNMENTS_SCHEMA: TableSchema<AssignmentFilter> = {
  filters: { state: (v) => v === 'open' || v === 'closed', class: (v) => UUID_PATTERN.test(v) },
  sorts: ['created'],
  defaultSort: 'created',
}

export const STATE_FILTERS: { value: AssignmentState | null; label: string }[] = [
  { value: null, label: 'Tất cả' },
  { value: 'open', label: 'Còn hạn' },
  { value: 'closed', label: 'Hết hạn' },
]

export const STATUS_BADGE: Record<AssignmentStatus, { label: string; variant: 'success' | 'reading' | 'muted' | 'destructive' }> = {
  done: { label: 'Đúng hạn', variant: 'success' },
  late: { label: 'Trễ', variant: 'reading' },
  pending: { label: 'Chưa làm', variant: 'muted' },
  overdue: { label: 'Chưa làm · quá hạn', variant: 'destructive' },
  hidden: { label: 'Chưa làm · nội dung đang ẩn', variant: 'muted' },
}

export function assignmentScope(a: { kind: AssignmentKind; parts: number[] | null; new_words: number | null }): string {
  if (a.kind === 'vocab_book') return `Học ${a.new_words} từ mới`
  return a.parts === null ? 'Thi thử · cả đề' : `Thi thử · Part ${a.parts.join(', ')}`
}

const DATE_TIME = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' })
export const formatDateTime = (value: string | Date) => DATE_TIME.format(new Date(value))

const pad = (n: number) => String(n).padStart(2, '0')
export const toDateInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

// A picked day means the last second of that day on the teacher's clock.
export function endOfDay(input: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input)
  if (match === null) return null
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 23, 59, 59)
}

export function daysFromToday(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return toDateInput(date)
}
