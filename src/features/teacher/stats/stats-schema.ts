import { UUID_PATTERN } from '../people/people-schema'
import type { TableSchema } from '../table/table-params'

export type StatsFilter = 'days' | 'class' | 'part' | 'min' | 'mode' | 'bucket'

// No value means every attempt counts.
export type AttemptMode = 'first' | 'latest'
export type ScoreBucket = 'week' | 'month'

export const DAY_FILTERS = [
  { value: '7', label: '7 ngày' },
  { value: '30', label: '30 ngày' },
  { value: '90', label: '90 ngày' },
  { value: null, label: 'Tất cả' },
] as const

export const PART_OPTIONS = ['1', '2', '3', '4', '5', '6', '7']
export const MIN_OPTIONS = ['1', '3', '5', '10', '20', '50']
// With a mode each student counts once per question, so the threshold counts students, not attempts.
export const defaultMin = (mode: AttemptMode | null) => (mode === null ? '10' : '3')

export const MODE_NOTES: Record<AttemptMode, string> = {
  first: 'Chỉ tính lần trả lời đầu tiên của mỗi học viên cho từng câu.',
  latest: 'Chỉ tính lần trả lời gần nhất của mỗi học viên cho từng câu.',
}

export const STATS_SCHEMA: TableSchema<StatsFilter> = {
  filters: {
    days: (value) => DAY_FILTERS.some((f) => f.value === value),
    class: (value) => UUID_PATTERN.test(value),
    part: (value) => PART_OPTIONS.includes(value),
    min: (value) => MIN_OPTIONS.includes(value),
    mode: (value) => value === 'first' || value === 'latest',
    bucket: (value) => value === 'month',
  },
  sorts: [],
  defaultSort: '',
}

export const toPercent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0)

// Fewer answers than this say more about luck than about skill.
export const MIN_ANSWERED = 20
