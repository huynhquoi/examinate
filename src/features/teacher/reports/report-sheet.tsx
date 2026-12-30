import './report-print.css'
import { ReportAssignmentsPage } from './report-assignments-page'
import { ReportAttendanceSection } from './report-attendance-section'
import { ReportCommentsPage } from './report-comments-page'
import { formatVnDay } from './report-format'
import { ReportProgressPage } from './report-progress-page'
import { ReportSummaryPage } from './report-summary-page'
import type { Report, ReportData } from './report-types'

type Props = { report: Report; data: ReportData; unsaved?: boolean }

export function ReportSheet({ report, data, unsaved = false }: Props) {
  const draft = report.status === 'draft'

  return (
    <div className="report-scroll">
      <article className="report-sheet" aria-label="Báo cáo học tập">
        {draft && (
          <p aria-hidden className="report-watermark">
            Bản nháp
          </p>
        )}
        <header>
          <h1 className="report-title">Báo cáo học tập TOEIC</h1>
          <p className="report-muted">
            {draft || report.finalized_at === null
              ? `Bản nháp, chưa chốt${unsaved ? ', có thay đổi chưa lưu' : ''}`
              : `Bản ${report.version} · chốt ngày ${formatVnDay(report.finalized_at)}`}
          </p>
        </header>
        <ReportSummaryPage data={data} />
        <ReportProgressPage data={data} />
        <ReportAssignmentsPage data={data} />
        {data.attendance && <ReportAttendanceSection attendance={data.attendance} />}
        <ReportCommentsPage number={data.attendance ? 5 : 4} comments={report.comments} />
      </article>
    </div>
  )
}
