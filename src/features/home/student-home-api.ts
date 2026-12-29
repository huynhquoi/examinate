import { callFunction } from '@/features/auth/call-function'
import { MalformedPayloadError } from '@/features/exam/exam-errors'
import { IdentityExpiredError } from '@/features/practice/practice-api'
import type { PracticeAttemptRow } from '@/features/practice/practice-types'
import type { GoalsToday, HomeAssignment, HomeProgress, HomeShelf, PeriodKey, PeriodStats } from './home-types'

export type { GoalsToday, HomeAssignment, HomeProgress, HomeShelf, PeriodKey, PeriodStats }

export type HomeStats = {
  examsDone: number
  attemptsDone: number
  bestFullScore: number | null
  dictationGroupsDone: number
  // Optional: an older student-home deploy omits it, which only hides the review tile.
  vocabDue?: number
}

export type HomeLatestAttempt = Omit<PracticeAttemptRow, 'duration_seconds'> & { exam_hidden: boolean }

export type StudentHome = {
  studentName: string
  stats: HomeStats
  latestAttempt: HomeLatestAttempt | null
  shelves: HomeShelf[]
  // Absent when the student-home function predates home progress, or the progress read failed.
  progress?: HomeProgress
  // Empty also when the function predates assignments or the read failed: the section just hides.
  assignments: HomeAssignment[]
}

const PERIOD_KEYS: PeriodKey[] = ['today', 'd7', 'd30', 'all']
const PERIOD_FIELDS: Array<keyof PeriodStats> = ['seconds', 'reading', 'listening', 'vocabReviews', 'dictationGroups']
const GOAL_FIELDS: Array<keyof GoalsToday> = ['reading', 'listening', 'vocab', 'dictation']

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const hasNumbers = (v: unknown, fields: string[]): boolean =>
  isRecord(v) && fields.every((f) => typeof v[f] === 'number')

export function parseProgress(raw: unknown): HomeProgress | undefined {
  if (!isRecord(raw) || !isRecord(raw.periods)) return undefined
  const periods = raw.periods
  const ok =
    PERIOD_KEYS.every((k) => hasNumbers(periods[k], PERIOD_FIELDS)) &&
    hasNumbers(raw.goalsToday, GOAL_FIELDS) &&
    hasNumbers(raw.streak, ['current', 'longest'])
  return ok ? (raw as unknown as HomeProgress) : undefined
}

const ASSIGNMENT_STATUSES = ['done', 'late', 'pending', 'overdue']

const isAssignment = (v: unknown): v is HomeAssignment =>
  isRecord(v) &&
  ['id', 'targetId', 'targetName', 'dueAt'].every((k) => typeof v[k] === 'string') &&
  !Number.isNaN(Date.parse(v.dueAt as string)) &&
  (v.kind === 'exam' || v.kind === 'vocab_book') &&
  (v.parts === null || Array.isArray(v.parts)) &&
  ASSIGNMENT_STATUSES.includes(v.status as string)

export const parseAssignments = (raw: unknown): HomeAssignment[] =>
  Array.isArray(raw) ? raw.filter(isAssignment) : []

export async function fetchStudentHome(signal?: AbortSignal): Promise<StudentHome> {
  const res = await callFunction('student-home', {}, signal)

  if (res.status === 403) throw new IdentityExpiredError('Không xác định được học sinh.')
  if (!res.ok) throw new Error(`student-home lỗi ${res.status}`)

  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null
  if (
    typeof body?.studentName !== 'string' ||
    typeof body?.stats !== 'object' ||
    body.stats === null ||
    typeof body?.latestAttempt !== 'object' ||
    !Array.isArray(body?.shelves)
  ) {
    throw new MalformedPayloadError('Máy chủ không trả đúng dữ liệu trang chủ.')
  }
  return {
    ...(body as unknown as StudentHome),
    progress: parseProgress(body.progress),
    assignments: parseAssignments(body.assignments),
  }
}
