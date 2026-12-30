import { vnDayKey } from './report-format'
import { COMMENT_FIELDS, type CommentKey, type Report, type ReportScore } from './report-types'

export type DraftForm = { from: string; to: string; finalAttemptId: string | null; comments: Record<CommentKey, string> }

export function formOf(report: Report): DraftForm {
  const comments = Object.fromEntries(COMMENT_FIELDS.map((f) => [f.key, report.comments[f.key] ?? '']))
  return {
    from: report.period_from,
    to: report.period_to,
    finalAttemptId: report.final_attempt_id,
    comments: comments as DraftForm['comments'],
  }
}

export const sameForm = (a: DraftForm, b: DraftForm) =>
  a.from === b.from &&
  a.to === b.to &&
  a.finalAttemptId === b.finalAttemptId &&
  COMMENT_FIELDS.every((f) => a.comments[f.key] === b.comments[f.key])

export const periodProblem = (from: string, to: string): string | null => {
  if (from === '' || to === '') return 'Cần chọn đủ ngày bắt đầu và ngày kết thúc.'
  return to < from ? 'Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.' : null
}

export const attemptsWithin = (trend: ReportScore[], from: string, to: string) =>
  trend.filter((t) => {
    const day = vnDayKey(t.submitted_at)
    return day >= from && day <= to
  })
