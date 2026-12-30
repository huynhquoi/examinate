export const STUDENT_TABS = [
  { value: null, label: 'Tổng quan' },
  { value: 'practice', label: 'Luyện tập' },
  { value: 'dictation', label: 'Nghe điền từ' },
  { value: 'vocab', label: 'Từ vựng' },
  { value: 'assignments', label: 'Bài giao' },
  { value: 'reports', label: 'Báo cáo' },
  { value: 'profile', label: 'Hồ sơ' },
] as const

export type StudentTab = (typeof STUDENT_TABS)[number]['value']

// An unknown value falls back to the first tab.
export const activeTabIndex = (value: string | null) =>
  Math.max(
    STUDENT_TABS.findIndex((t) => t.value === value),
    0,
  )
