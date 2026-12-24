import type { FeedItem } from './history-feed'

export type TimeFilter = 'all' | 'today' | '7d' | '30d'
export type TypeFilter = 'all' | 'full' | 'listening' | 'reading'
export type StatusFilter = 'all' | 'done' | 'doing' | 'incomplete'
export type FeedStatus = Exclude<StatusFilter, 'all'>
export type HistoryFilters = { time: TimeFilter; type: TypeFilter; status: StatusFilter; query: string }
export type DayGroup = { key: number; label: string; items: FeedItem[] }

export const DEFAULT_FILTERS: HistoryFilters = { time: 'all', type: 'all', status: 'all', query: '' }

const DAY_MS = 86_400_000
// Asia/Saigon is UTC+7 with no DST, so a fixed offset gives exact local days on any device.
const SAIGON_OFFSET_MS = 7 * 3_600_000
const TIME_WINDOW_DAYS: Record<Exclude<TimeFilter, 'all'>, number> = { today: 1, '7d': 7, '30d': 30 }
const pad2 = (n: number): string => String(n).padStart(2, '0')

export const saigonDayIndex = (iso: string): number => Math.floor((new Date(iso).getTime() + SAIGON_OFFSET_MS) / DAY_MS)

export function saigonDateLabel(dayIndex: number): string {
  const d = new Date(dayIndex * DAY_MS)
  return `${pad2(d.getUTCDate())}/${pad2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`
}

export function dayGroupLabel(dayIndex: number, now: Date): string {
  const diff = saigonDayIndex(now.toISOString()) - dayIndex
  const date = saigonDateLabel(dayIndex)
  if (diff <= 0) return `${date} (Hôm nay)`
  if (diff === 1) return `${date} (Hôm qua)`
  return date
}

export function inTimeWindow(iso: string, time: TimeFilter, now: Date): boolean {
  if (time === 'all') return true
  const age = saigonDayIndex(now.toISOString()) - saigonDayIndex(iso)
  return age < TIME_WINDOW_DAYS[time]
}

export function feedType(item: FeedItem): Exclude<TypeFilter, 'all'> | 'mixed' {
  if (item.latest.kind === 'full') return 'full'
  const parts = item.latest.parts
  if (parts.length === 0) return 'mixed'
  if (parts.every((p) => p <= 4)) return 'listening'
  if (parts.every((p) => p >= 5)) return 'reading'
  return 'mixed'
}

export function feedStatus(item: FeedItem): FeedStatus {
  if (item.latest.kind !== 'study') return 'done'
  if (item.latest.total > 0 && item.latest.done >= item.latest.total) return 'done'
  return item.open ? 'doing' : 'incomplete'
}

// Null when nothing was answered yet, so the UI shows a dash instead of 0%.
export function feedAccuracy(item: FeedItem): number | null {
  const denominator = item.latest.kind === 'study' ? item.latest.done : item.latest.total
  return denominator > 0 ? Math.round((item.correct / denominator) * 100) : null
}

export function ringNumbers(item: FeedItem): { current: number; total: number } {
  return item.latest.kind === 'study'
    ? { current: item.latest.done, total: item.latest.total }
    : { current: item.latest.correct, total: item.latest.total }
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  return h > 0 ? `${h}:${pad2(m)}:${pad2(sec)}` : `${pad2(m)}:${pad2(sec)}`
}

function partsText(parts: number[]): string {
  const sorted = [...parts].sort((a, b) => a - b)
  const contiguous = sorted.length >= 3 && sorted.every((p, i) => i === 0 || p === sorted[i - 1] + 1)
  return contiguous ? `Part ${sorted[0]}–${sorted[sorted.length - 1]}` : `Part ${sorted.join(', ')}`
}

export function scopeText(item: FeedItem): string {
  if (item.latest.kind === 'full') return `Toàn đề (${item.latest.total} câu)`
  const text = partsText(item.latest.parts)
  const type = feedType(item)
  const whole = item.latest.parts.length >= 3
  if (type === 'listening' && whole) return `Nghe ${text}`
  if (type === 'reading' && whole) return `Đọc ${text}`
  return text
}

export function applyFilters(items: FeedItem[], f: HistoryFilters, now: Date): FeedItem[] {
  const q = f.query.trim().toLowerCase()
  return items.filter(
    (i) =>
      inTimeWindow(i.at, f.time, now) &&
      (f.type === 'all' || feedType(i) === f.type) &&
      (f.status === 'all' || feedStatus(i) === f.status) &&
      (q === '' || i.examTitle.toLowerCase().includes(q)),
  )
}

export const hasActiveFilters = (f: HistoryFilters): boolean =>
  f.time !== 'all' || f.type !== 'all' || f.status !== 'all' || f.query.trim() !== ''

// Items must already be sorted newest first.
export function groupByDaySaigon(items: FeedItem[], now: Date = new Date()): DayGroup[] {
  const groups: DayGroup[] = []
  for (const item of items) {
    const key = saigonDayIndex(item.at)
    const last = groups[groups.length - 1]
    if (last && last.key === key) last.items.push(item)
    else groups.push({ key, label: dayGroupLabel(key, now), items: [item] })
  }
  return groups
}

export function historyStats(items: FeedItem[]): { total: number; exams: number } {
  return { total: items.length, exams: new Set(items.map((i) => i.examId)).size }
}

export function resultHref(item: FeedItem): string {
  if (item.attemptId !== null) return `/history/${item.attemptId}`
  return `/practice/${item.examId}#lich-su`
}
