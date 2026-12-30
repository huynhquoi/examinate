import { exportWorkbook, type ExportColumn } from '../export-workbook'
import type { ClassProgressRow } from '../use-classes'

const COLUMNS: ExportColumn<ClassProgressRow>[] = [
  { header: 'Họ tên', width: 28, value: (r) => r.full_name },
  { header: 'Mã', width: 14, value: (r) => r.student_code },
  { header: 'Tài khoản', width: 32, value: (r) => r.email },
  { header: 'Học gần nhất', width: 16, value: (r) => (r.last_activity_at ? new Date(r.last_activity_at).toLocaleDateString('vi-VN') : 'Chưa học') },
  { header: 'Bài quá hạn', width: 14, value: (r) => r.overdue_assignments },
  { header: 'Full test', width: 12, value: (r) => r.full_tests },
  { header: 'Điểm cao nhất', width: 16, value: (r) => r.best_total },
  { header: 'Điểm gần nhất', width: 16, value: (r) => r.latest_total },
  { header: 'Lượt theo Part', width: 16, value: (r) => r.part_attempts },
  { header: 'Câu luyện tập', width: 16, value: (r) => r.study_answered },
  { header: 'Nghe điền từ', width: 14, value: (r) => r.dictation_attempts },
]

export const exportStudents = (className: string, rows: readonly ClassProgressRow[]) =>
  exportWorkbook({ sheet: 'Học viên', fileName: `hoc-vien-${className}`, columns: COLUMNS, rows })
