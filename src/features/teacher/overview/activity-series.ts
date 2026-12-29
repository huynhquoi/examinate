import type { ChartConfig } from '@/components/ui/chart'
import type { ActivityDay } from './use-learning-activity'

export const ACTIVITIES = [
  { key: 'exam', label: 'Thi thử' },
  { key: 'study', label: 'Luyện tập' },
  { key: 'dictation', label: 'Nghe điền từ' },
  { key: 'vocab', label: 'Flashcard' },
] as const

export const ACTIVITY_CONFIG: ChartConfig = Object.fromEntries(
  ACTIVITIES.map(({ key, label }) => [key, { label, color: `var(--activity-${key})` }]),
)

export const totalOf = (days: ActivityDay[], key: (typeof ACTIVITIES)[number]['key']) =>
  days.reduce((sum, day) => sum + day[key], 0)

// From the text: `new Date('2026-12-29')` is UTC and shows the day before in some time zones.
export const dayLabel = (day: string) => day.slice(5).split('-').reverse().join('/')
