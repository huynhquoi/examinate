import type { PracticeAttemptRow, StudySessionRow } from './practice-history-types'

export type ExamStatus = 'none' | 'doing' | 'done'

export type ExamLatest =
  | { kind: 'study'; parts: number[]; done: number; total: number; at: string }
  | { kind: 'full'; score: number | null; correct: number; total: number; at: string; attemptId?: string }
  | { kind: 'part'; parts: number[]; correct: number; total: number; at: string; attemptId?: string }

export type ExamActivity = {
  status: ExamStatus
  latest: ExamLatest | null
  // Parts of the newest study session when it still has unanswered questions.
  resumeParts: number[] | null
  historyCount: number
}

const MAX_SCORE = 990
const DAY_MS = 86_400_000

export const isOpenSession = (s: StudySessionRow): boolean => s.closed_at === null && s.done_count < s.total_count
const startOfDay = (d: Date): number => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
const pad2 = (n: number): string => String(n).padStart(2, '0')

export const studyScopeLabel = (parts: number[]): string => `Part ${parts.join(', ')}`

export function relativeDayLabel(iso: string, now: Date = new Date()): string {
  const d = new Date(iso)
  const diff = Math.round((startOfDay(now) - startOfDay(d)) / DAY_MS)
  if (diff <= 0) return 'Hôm nay'
  if (diff === 1) return 'Hôm qua'
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}`
}

function attemptLatest(a: PracticeAttemptRow & { submitted_at: string }): ExamLatest {
  const correct = a.raw_correct ?? 0
  const total = a.raw_total ?? 0
  const attemptId = a.attempt_id
  if (a.scope === 'full') return { kind: 'full', score: a.total_score, correct, total, at: a.submitted_at, attemptId }
  return { kind: 'part', parts: a.parts ?? [], correct, total, at: a.submitted_at, attemptId }
}

const timeOf = (latest: ExamLatest): number => new Date(latest.at).getTime()

export const EMPTY_ACTIVITY: ExamActivity = { status: 'none', latest: null, resumeParts: null, historyCount: 0 }

const blank = (): ExamActivity => ({ ...EMPTY_ACTIVITY })

export function summarizeExamActivity(
  attempts: PracticeAttemptRow[],
  sessions: StudySessionRow[],
): Map<string, ExamActivity> {
  const map = new Map<string, ExamActivity>()
  const get = (examId: string): ExamActivity => {
    const found = map.get(examId)
    if (found) return found
    const fresh = blank()
    map.set(examId, fresh)
    return fresh
  }
  const consider = (act: ExamActivity, candidate: ExamLatest) => {
    if (act.latest === null || timeOf(candidate) > timeOf(act.latest)) act.latest = candidate
  }

  for (const a of attempts) {
    const act = get(a.exam_id)
    if (a.submitted_at === null) {
      act.status = 'doing'
      continue
    }
    act.historyCount += 1
    consider(act, attemptLatest({ ...a, submitted_at: a.submitted_at }))
  }

  const newestSession = new Map<string, StudySessionRow>()
  for (const s of sessions) {
    const act = get(s.exam_id)
    act.historyCount += 1
    consider(act, { kind: 'study', parts: s.parts, done: s.done_count, total: s.total_count, at: s.last_activity_at })
    if (isOpenSession(s)) act.status = 'doing'
    const prev = newestSession.get(s.exam_id)
    if (!prev || s.last_activity_at > prev.last_activity_at) newestSession.set(s.exam_id, s)
  }
  for (const [examId, s] of newestSession) {
    if (isOpenSession(s)) get(examId).resumeParts = s.parts
  }

  for (const act of map.values()) {
    if (act.status !== 'doing' && act.latest !== null) act.status = 'done'
  }
  return map
}

export type LatestView = { fraction: number; ringLabel: string; ringCaption: string; line1: string; line2: string }

export function describeLatest(latest: ExamLatest, now: Date = new Date()): LatestView {
  const when = relativeDayLabel(latest.at, now)
  if (latest.kind === 'study') {
    const fraction = latest.total > 0 ? latest.done / latest.total : 0
    return {
      fraction,
      ringLabel: `${Math.round(fraction * 100)}%`,
      ringCaption: 'đã làm',
      line1: `Luyện tập · ${studyScopeLabel(latest.parts)}`,
      line2: `${latest.done}/${latest.total} câu · ${when}`,
    }
  }
  if (latest.kind === 'full') {
    const score = latest.score ?? 0
    return {
      fraction: score / MAX_SCORE,
      ringLabel: String(score),
      ringCaption: 'điểm',
      line1: 'Thi thử · Full test',
      line2: `${score}/${MAX_SCORE} · ${when}`,
    }
  }
  return {
    fraction: latest.total > 0 ? latest.correct / latest.total : 0,
    ringLabel: `${latest.correct}/${latest.total}`,
    ringCaption: 'đúng',
    line1: `Thi thử · ${studyScopeLabel(latest.parts)}`,
    line2: `${latest.correct}/${latest.total} câu đúng · ${when}`,
  }
}
