import { isOpenSession } from '../practice/exam-activity'
import type { StudySessionRow } from '../practice/practice-history-types'
import type { GoalsToday, HomeShelf, PeriodKey, PeriodStats } from './home-types'

export type GoalKey = keyof GoalsToday

// Fixed daily goals (no table, no per-student setting).
export const DAILY_GOALS: ReadonlyArray<{ key: GoalKey; label: string; unit: string; target: number }> = [
  { key: 'reading', label: 'Đọc', unit: 'câu', target: 30 },
  { key: 'listening', label: 'Nghe', unit: 'câu', target: 30 },
  { key: 'vocab', label: 'Từ vựng', unit: 'từ', target: 20 },
  { key: 'dictation', label: 'Nghe điền từ', unit: 'đoạn', target: 3 },
]

export type GoalDef = (typeof DAILY_GOALS)[number]
export type GoalRow = GoalDef & { value: number; remaining: number; done: boolean; fraction: number }

export function goalRows(goals: GoalsToday): GoalRow[] {
  return DAILY_GOALS.map((g) => {
    const value = goals[g.key]
    const remaining = Math.max(0, g.target - value)
    return { ...g, value, remaining, done: remaining === 0, fraction: Math.min(1, value / g.target) }
  })
}

export const goalsDoneCount = (rows: GoalRow[]): number => rows.filter((r) => r.done).length

// Days a period spans; null = all time (no target).
export const PERIOD_DAYS: Record<PeriodKey, number | null> = { today: 1, d7: 7, d30: 30, all: null }

const PERIOD_FIELD: Record<GoalKey, keyof PeriodStats> = {
  reading: 'reading',
  listening: 'listening',
  vocab: 'vocabReviews',
  dictation: 'dictationGroups',
}

export type PeriodRow = GoalDef & { value: number; periodTarget: number | null; fraction: number; done: boolean }

export function periodRows(stats: PeriodStats, period: PeriodKey): PeriodRow[] {
  const days = PERIOD_DAYS[period]
  return DAILY_GOALS.map((g) => {
    const value = stats[PERIOD_FIELD[g.key]]
    const periodTarget = days === null ? null : g.target * days
    const fraction = periodTarget === null ? 0 : Math.min(1, value / periodTarget)
    return { ...g, value, periodTarget, fraction, done: periodTarget !== null && value >= periodTarget }
  })
}

// Ring arc: mean of the capped row ratios; null for all-time (nothing to measure against).
export function periodFraction(rows: PeriodRow[]): number | null {
  if (rows.some((r) => r.periodTarget === null)) return null
  return rows.reduce((sum, r) => sum + r.fraction, 0) / rows.length
}

export function formatStudyTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  if (seconds > 0 && minutes === 0) return '<1 phút'
  const h = Math.floor(minutes / 60)
  return h > 0 ? `${h}g ${minutes % 60}p` : `${minutes} phút`
}

export const LISTENING_PARTS = [1, 2, 3, 4]
export const READING_PARTS = [5, 6, 7]

export const studyPath = (examId: string, parts: number[]): string => `/practice/${examId}/study?parts=${parts.join(',')}`

export function newestOpenSession(sessions: StudySessionRow[]): StudySessionRow | null {
  const open = sessions.filter(isOpenSession)
  if (open.length === 0) return null
  return open.reduce((a, b) => (b.last_activity_at > a.last_activity_at ? b : a))
}

// Exam for the Nghe/Đọc quick tiles: newest open session covering those parts, else the first latest-shelf exam.
export function suggestStudyExam(
  kind: 'listening' | 'reading',
  sessions: StudySessionRow[],
  shelves: HomeShelf[],
): string | null {
  const wanted = kind === 'listening' ? LISTENING_PARTS : READING_PARTS
  const open = sessions
    .filter((s) => isOpenSession(s) && s.parts.some((p) => wanted.includes(p)))
    .sort((a, b) => (a.last_activity_at < b.last_activity_at ? 1 : -1))
  if (open.length > 0) return open[0].exam_id

  const pool = [...shelves.filter((s) => s.tag === null), ...shelves.filter((s) => s.tag !== null)]
  for (const shelf of pool) {
    const exam = shelf.exams.find((e) => (kind === 'listening' ? e.hasListening : true))
    if (exam) return exam.id
  }
  return null
}

export type QuickTargets = Record<'mock' | 'listening' | 'reading' | 'dictation' | 'vocab' | 'history', string>

export function quickTargets(sessions: StudySessionRow[], shelves: HomeShelf[]): QuickTargets {
  const to = (kind: 'listening' | 'reading', parts: number[]): string => {
    const examId = suggestStudyExam(kind, sessions, shelves)
    return examId === null ? '/practice' : studyPath(examId, parts)
  }
  return {
    mock: '/practice',
    listening: to('listening', LISTENING_PARTS),
    reading: to('reading', READING_PARTS),
    dictation: '/dictation',
    vocab: '/vocab',
    history: '/history',
  }
}

export const GOAL_TARGET_KEY: Record<GoalKey, keyof QuickTargets> = {
  reading: 'reading',
  listening: 'listening',
  vocab: 'vocab',
  dictation: 'dictation',
}
