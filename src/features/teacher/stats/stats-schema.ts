import { UUID_PATTERN } from '../people/people-schema'
import type { TableSchema } from '../table/table-params'

export type StatsFilter = 'days' | 'class' | 'part' | 'min'

export const DAY_FILTERS = [
  { value: '7', label: '7 ngày' },
  { value: '30', label: '30 ngày' },
  { value: '90', label: '90 ngày' },
  { value: null, label: 'Tất cả' },
] as const

export const PART_OPTIONS = ['1', '2', '3', '4', '5', '6', '7']
export const MIN_OPTIONS = ['3', '5', '10', '20', '50']
export const DEFAULT_MIN = '10'

export const STATS_SCHEMA: TableSchema<StatsFilter> = {
  filters: {
    days: (value) => DAY_FILTERS.some((f) => f.value === value),
    class: (value) => UUID_PATTERN.test(value),
    part: (value) => PART_OPTIONS.includes(value),
    min: (value) => MIN_OPTIONS.includes(value),
  },
  sorts: [],
  defaultSort: '',
}

export const toPercent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0)

// Fewer answers than this say more about luck than about skill.
export const MIN_ANSWERED = 20
