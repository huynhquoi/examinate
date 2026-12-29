export const ACTIVITIES = [
  { key: 'exam', label: 'Thi thử' },
  { key: 'study', label: 'Luyện tập' },
  { key: 'dictation', label: 'Nghe điền từ' },
  { key: 'vocab', label: 'Flashcard' },
] as const

type ActivityKey = (typeof ACTIVITIES)[number]['key']

export const totalOf = (days: Record<ActivityKey, number>[], key: ActivityKey) =>
  days.reduce((sum, day) => sum + day[key], 0)

// From the text: `new Date('2026-12-29')` is UTC and shows the day before in some time zones.
export const dayLabel = (day: string) => day.slice(5).split('-').reverse().join('/')
