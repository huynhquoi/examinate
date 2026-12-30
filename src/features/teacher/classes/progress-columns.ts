import { useState } from 'react'

export const PROGRESS_COLUMNS = [
  { key: 'last_activity', label: 'Học gần nhất', shown: true },
  { key: 'active_days', label: 'Ngày học / 7 ngày', shown: true },
  { key: 'latest_total', label: 'Điểm gần nhất', shown: true },
  { key: 'goal', label: 'Mục tiêu', shown: true },
  { key: 'assignments', label: 'Bài giao đã xong', shown: true },
  { key: 'status', label: 'Trạng thái', shown: true },
  { key: 'overdue', label: 'Bài quá hạn', shown: false },
  { key: 'full_tests', label: 'Full test', shown: false },
  { key: 'best_total', label: 'Điểm cao nhất', shown: false },
  { key: 'part_attempts', label: 'Lượt theo Part', shown: false },
  { key: 'study_answered', label: 'Câu luyện tập', shown: false },
  { key: 'dictation_attempts', label: 'Nghe điền từ', shown: false },
] as const

export type ProgressColumnKey = (typeof PROGRESS_COLUMNS)[number]['key']

const STORAGE_KEY = 'class-progress-columns'
const DEFAULT_KEYS: ProgressColumnKey[] = PROGRESS_COLUMNS.filter((c) => c.shown).map((c) => c.key)

function readSaved(): ProgressColumnKey[] {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (Array.isArray(saved)) return PROGRESS_COLUMNS.filter((c) => saved.includes(c.key)).map((c) => c.key)
  } catch {
    // Blocked storage or a broken value: the default columns are fine.
  }
  return DEFAULT_KEYS
}

export function useProgressColumns() {
  const [visible, setVisible] = useState(readSaved)
  const toggle = (key: ProgressColumnKey) => {
    const next = visible.includes(key) ? visible.filter((k) => k !== key) : [...visible, key]
    setVisible(next)
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch {
      // Not remembered on this device, the choice still holds for this visit.
    }
  }
  return { visible, toggle }
}
