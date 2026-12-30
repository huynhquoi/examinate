import { assignmentScope } from '../assignments/assignment-status'
import { formatVnDay } from './report-format'
import { ReportSection, ReportTile } from './report-section'
import type { ReportAssignmentStatus, ReportData } from './report-types'

const STATUS_LABEL: Record<ReportAssignmentStatus, string> = {
  on_time: 'Đúng hạn',
  late: 'Trễ',
  open: 'Chưa xong, còn hạn',
  overdue: 'Chưa xong, quá hạn',
}

export function ReportAssignmentsPage({ data }: { data: ReportData }) {
  const { assignments, assignment_counts: counts } = data

  return (
    <ReportSection title="3. Bài giao">
      <h3 className="report-subtitle">Bài được giao trong kỳ</h3>
      {assignments.length === 0 ? (
        <p>Không có bài giao trong kỳ này.</p>
      ) : (
        <>
          <div className="report-tiles">
            <ReportTile label="Đúng hạn" value={String(counts.on_time)} />
            <ReportTile label="Trễ" value={String(counts.late)} />
            <ReportTile label="Chưa xong, còn hạn" value={String(counts.open)} />
            <ReportTile label="Chưa xong, quá hạn" value={String(counts.overdue)} />
          </div>
          <table className="report-table report-table-long">
            <thead>
              <tr>
                <th>Bài giao</th>
                <th>Hạn</th>
                <th>Ngày xong</th>
                <th>Kết quả</th>
              </tr>
            </thead>
            <tbody>
              {assignments.map((a, i) => (
                <tr key={i}>
                  <td>
                    {a.title}
                    <span className="report-muted report-block">{assignmentScope(a)}</span>
                  </td>
                  <td className="report-nowrap">{formatVnDay(a.due_at)}</td>
                  <td className="report-nowrap">{a.completed_at === null ? '–' : formatVnDay(a.completed_at)}</td>
                  <td>{STATUS_LABEL[a.status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </ReportSection>
  )
}
