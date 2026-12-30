import { ReportSection } from './report-section'
import { COMMENT_FIELDS, type ReportComments } from './report-types'

export function ReportCommentsPage({ number, comments }: { number: number; comments: ReportComments }) {
  const filled = COMMENT_FIELDS.filter((f) => comments[f.key]?.trim())
  if (filled.length === 0) return null

  return (
    <ReportSection title={`${number}. Nhận xét của giáo viên`}>
      {filled.map((f) => (
        <div key={f.key}>
          <h3 className="report-subtitle">{f.label}</h3>
          <p className="report-comment">{comments[f.key]?.trim()}</p>
        </div>
      ))}
    </ReportSection>
  )
}
