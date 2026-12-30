import { formatDay } from '../classes/class-dates'
import { formatGain, formatVnDay, orNoData, sectionScores } from './report-format'
import { ReportSection, ReportTile } from './report-section'
import type { ReportData } from './report-types'

export function ReportSummaryPage({ data }: { data: ReportData }) {
  const { entry, final, assignment_counts: counts } = data
  const facts = [
    ['Học viên', data.student.name],
    ['Mã học viên', orNoData(data.student.code)],
    ['Lớp', data.class.name],
    ['Giáo viên', orNoData(data.class.teacher_name)],
    ['Kỳ báo cáo', `${formatDay(data.period.from)} – ${formatDay(data.period.to)}`],
  ]

  return (
    <ReportSection title="1. Tổng kết">
      <dl className="report-facts">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="report-muted">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      <h3 className="report-subtitle">Điểm TOEIC</h3>
      <div className="report-tiles">
        <ReportTile label="Đầu vào" value={orNoData(entry.total)} note={sectionScores(entry)} />
        <ReportTile
          label="Đầu ra"
          value={orNoData(final?.total)}
          note={final && `${sectionScores(final)} · ${formatVnDay(final.submitted_at)}`}
        />
        <ReportTile label="Mức tăng" value={formatGain(data.gain)} note={data.gain === null ? null : 'Đầu ra so với đầu vào'} />
        <ReportTile label="Mục tiêu" value={orNoData(data.target_total)} />
      </div>
      {final && <p className="report-muted">Bài đầu ra: {final.title}</p>}

      <h3 className="report-subtitle">Quá trình học trong kỳ</h3>
      <div className="report-tiles">
        <ReportTile label="Bài thi thử cả đề" value={String(data.full_count)} />
        <ReportTile label="Lượt thi thử theo Part" value={String(data.part_count)} />
        <ReportTile label="Số ngày có học" value={String(data.study_days)} />
        <ReportTile
          label="Bài giao đã xong"
          value={counts.total === 0 ? 'Không có bài giao' : `${counts.on_time + counts.late}/${counts.total}`}
        />
      </div>
    </ReportSection>
  )
}
