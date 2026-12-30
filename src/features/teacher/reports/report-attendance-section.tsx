import { ABSENCE_REASONS } from '@/features/attendance/absence-reasons'
import { formatSessionTime } from './report-format'
import { ReportSection } from './report-section'
import type { ReportAttendance } from './report-types'

function reasonText(reason: string, note: string | null): string {
  const label = ABSENCE_REASONS.find((r) => r.value === reason)?.label ?? 'Khác'
  return note?.trim() ? `${label}: ${note.trim()}` : label
}

export function ReportAttendanceSection({ attendance }: { attendance: ReportAttendance }) {
  const { marked, present, absent, unmarked, absences } = attendance

  return (
    <ReportSection title="4. Thời gian học tập">
      {marked === 0 ? (
        <p>{unmarked > 0 ? 'Chưa có buổi nào được điểm danh trong kỳ này.' : 'Em chưa được tính trong buổi điểm danh nào của kỳ này.'}</p>
      ) : absent === 0 ? (
        <p>
          Đi học đủ {present}/{marked} buổi đã điểm danh.
        </p>
      ) : (
        <>
          <p>
            Có mặt {present}/{marked} buổi đã điểm danh, nghỉ {absent} buổi.
          </p>
          <table className="report-table report-table-absences">
            <thead>
              <tr>
                <th>Ngày</th>
                <th>Lý do nghỉ</th>
              </tr>
            </thead>
            <tbody>
              {absences.map((a) => (
                <tr key={a.starts_at}>
                  <td className="report-nowrap">{formatSessionTime(a.starts_at)}</td>
                  <td>{reasonText(a.reason, a.note)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {unmarked > 0 && (
        <p className="report-muted">
          {unmarked} buổi chưa được điểm danh{marked > 0 ? ' nên chưa tính ở trên' : ''}.
        </p>
      )}
    </ReportSection>
  )
}
