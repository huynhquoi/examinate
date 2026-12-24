import { studyScopeLabel, type ExamActivity } from './exam-activity'

const MAX_SCORE = 990

export type CardProgress = {
  done: boolean
  fraction: number
  ringText: string
  line: string
}

export type CardAction =
  | { kind: 'start' }
  | { kind: 'resume'; parts: number[] }
  | { kind: 'done'; resultHref: string; redoTab: 'test' | 'study' }

const percent = (fraction: number): string => `${Math.round(fraction * 100)}%`

export function describeCardProgress(activity: ExamActivity): CardProgress {
  const { latest } = activity
  if (latest === null) {
    return { done: false, fraction: 0, ringText: '0%', line: activity.status === 'doing' ? 'Đang làm dở' : 'Chưa bắt đầu' }
  }
  const finished = activity.status === 'done'
  if (latest.kind === 'study') {
    const fraction = latest.total > 0 ? latest.done / latest.total : 0
    const done = finished && fraction >= 1
    const counts = `${latest.done} / ${latest.total} câu`
    const line = done ? `Luyện tập · ${studyScopeLabel(latest.parts)} · ${counts}` : `Đã làm ${counts}`
    return { done, fraction, ringText: percent(fraction), line }
  }
  if (latest.kind === 'full') {
    const score = latest.score ?? 0
    return { done: finished, fraction: score / MAX_SCORE, ringText: percent(score / MAX_SCORE), line: `Thi thử · ${score} điểm` }
  }
  const fraction = latest.total > 0 ? latest.correct / latest.total : 0
  const line = `Thi thử · ${studyScopeLabel(latest.parts)} · ${latest.correct}/${latest.total} câu đúng`
  return { done: finished, fraction, ringText: percent(fraction), line }
}

export function describeCardAction(examId: string, activity: ExamActivity): CardAction {
  if (activity.resumeParts !== null) return { kind: 'resume', parts: activity.resumeParts }
  const { latest } = activity
  if (activity.status !== 'done' || latest === null) return { kind: 'start' }
  if (latest.kind === 'study') return { kind: 'done', resultHref: `/practice/${examId}#lich-su`, redoTab: 'study' }
  const resultHref = latest.attemptId ? `/history/${latest.attemptId}` : `/practice/${examId}#lich-su`
  return { kind: 'done', resultHref, redoTab: 'test' }
}

export type ExamOverview = { doing: number; done: number; none: number; total: number; percent: number }

// Counts only visible exams; history may reference hidden ones.
export function summarizeOverview(activities: Map<string, ExamActivity>, visibleExamIds: string[]): ExamOverview {
  let doing = 0
  let done = 0
  for (const id of visibleExamIds) {
    const status = activities.get(id)?.status
    if (status === 'doing') doing += 1
    else if (status === 'done') done += 1
  }
  const total = visibleExamIds.length
  return { doing, done, none: total - doing - done, total, percent: total > 0 ? Math.round((done / total) * 100) : 0 }
}
