import { type ExamLatest, isOpenSession, relativeDayLabel } from './exam-activity'
import type { PracticeAttemptRow, StudySessionRow } from './practice-history-types'

export type FeedMode = 'all' | 'test' | 'study'

export type FeedItem = {
  key: string
  mode: 'test' | 'study'
  examId: string
  examTitle: string
  latest: ExamLatest
  // Instant used for ordering and grouping: submitted_at for tests, last_activity_at for study.
  at: string
  attemptId: string | null
  // Study session that still has unanswered questions (offers "Tiếp tục").
  open: boolean
  // Correct answers so far: raw_correct for tests, correct_count for study.
  correct: number
  // Reported by the student at submit; study sessions have no cheap source.
  durationSeconds: number | null
}

export type FeedStats = { open: number; testCount: number; bestScore: number | null }

export type FeedGroup = { label: string; items: FeedItem[] }

const MAX_SCORE = 990
const pad2 = (n: number): string => String(n).padStart(2, '0')
const timeOf = (iso: string): number => new Date(iso).getTime()

export function isFeedMode(raw: string | null): raw is FeedMode {
  return raw === 'all' || raw === 'test' || raw === 'study'
}

export function buildFeed(attempts: PracticeAttemptRow[], sessions: StudySessionRow[]): FeedItem[] {
  const items: FeedItem[] = []
  for (const a of attempts) {
    if (a.submitted_at === null) continue
    const correct = a.raw_correct ?? 0
    const total = a.raw_total ?? 0
    const latest: ExamLatest =
      a.scope === 'full'
        ? { kind: 'full', score: a.total_score, correct, total, at: a.submitted_at }
        : { kind: 'part', parts: a.parts ?? [], correct, total, at: a.submitted_at }
    items.push({
      key: `t-${a.attempt_id}`,
      mode: 'test',
      examId: a.exam_id,
      examTitle: a.exam_title,
      latest,
      at: a.submitted_at,
      attemptId: a.attempt_id,
      open: false,
      correct,
      durationSeconds: a.duration_seconds ?? null,
    })
  }
  for (const s of sessions) {
    items.push({
      key: `s-${s.session_id}`,
      mode: 'study',
      examId: s.exam_id,
      examTitle: s.exam_title,
      latest: { kind: 'study', parts: s.parts, done: s.done_count, total: s.total_count, at: s.last_activity_at },
      at: s.last_activity_at,
      attemptId: null,
      open: isOpenSession(s),
      correct: s.correct_count,
      durationSeconds: null,
    })
  }
  return items.sort((x, y) => timeOf(y.at) - timeOf(x.at))
}

export const filterFeed = (items: FeedItem[], mode: FeedMode): FeedItem[] =>
  mode === 'all' ? items : items.filter((i) => i.mode === mode)

// Study sessions never count toward "Lượt thi thử" or "Điểm cao nhất".
export function feedStats(attempts: PracticeAttemptRow[], sessions: StudySessionRow[]): FeedStats {
  let open = sessions.filter(isOpenSession).length
  let testCount = 0
  let bestScore: number | null = null
  for (const a of attempts) {
    if (a.submitted_at === null) {
      open += 1
      continue
    }
    testCount += 1
    if (a.scope === 'full' && a.total_score !== null && (bestScore === null || a.total_score > bestScore)) {
      bestScore = a.total_score
    }
  }
  return { open, testCount, bestScore }
}

const dayKey = (iso: string): string => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

export function groupByDay(items: FeedItem[], now: Date = new Date()): FeedGroup[] {
  const groups: FeedGroup[] = []
  let currentKey = ''
  for (const item of items) {
    const key = dayKey(item.at)
    if (key !== currentKey) {
      groups.push({ label: relativeDayLabel(item.at, now), items: [] })
      currentKey = key
    }
    groups[groups.length - 1].items.push(item)
  }
  return groups
}

export function feedModeLabel(item: FeedItem): string {
  return item.mode === 'test' ? 'Thi thử' : 'Luyện tập'
}

export function feedScopeLabel(latest: ExamLatest): string {
  return latest.kind === 'full' ? 'Full test' : `Part ${latest.parts.join(', ')}`
}

export function feedResultText(latest: ExamLatest): string {
  if (latest.kind === 'study') return `${latest.done}/${latest.total} câu`
  if (latest.kind === 'full') return `${latest.score ?? 0}/${MAX_SCORE}`
  return `${latest.correct}/${latest.total} câu đúng`
}

export function feedTime(iso: string): string {
  const d = new Date(iso)
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

export function feedDateTime(iso: string): string {
  const d = new Date(iso)
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)} · ${feedTime(iso)}`
}

// A finished item shows the green check instead of a progress ring.
export const feedIsComplete = (item: FeedItem): boolean =>
  item.latest.kind === 'study' ? item.latest.total > 0 && item.latest.done >= item.latest.total : item.attemptId !== null

export function feedHref(item: FeedItem): string {
  if (item.attemptId !== null) return `/history/${item.attemptId}`
  if (item.latest.kind === 'study' && item.open) {
    return `/practice/${item.examId}/study?parts=${item.latest.parts.join(',')}`
  }
  return `/practice/${item.examId}`
}
