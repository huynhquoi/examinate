import { exportWorkbook, type ExportColumn } from '../export-workbook'
import { isFeeUnset, type TuitionClass, type TuitionDebtor } from './use-tuition-overview'

type TeacherName = ((teacherId: string) => string) | null

// Amounts stay numbers so the sheet can add them up.
export function exportTuitionClasses(rows: readonly TuitionClass[], teacherName: TeacherName) {
  const teacher: ExportColumn<TuitionClass>[] = teacherName
    ? [{ header: 'Giáo viên', width: 24, value: (c) => teacherName(c.teacher_id) }]
    : []
  return exportWorkbook({
    sheet: 'Học phí từng lớp',
    fileName: 'hoc-phi-tung-lop',
    columns: [
      { header: 'Lớp', width: 24, value: (c) => c.class_name },
      ...teacher,
      { header: 'Trạng thái', width: 14, value: (c) => (c.ended_at === null ? 'Đang dạy' : 'Đã kết thúc') },
      { header: 'Sĩ số', width: 10, value: (c) => c.member_count },
      { header: 'Chưa có mức học phí', width: 20, value: (c) => c.unset_count },
      { header: 'Phải thu', width: 16, value: (c) => (isFeeUnset(c) ? null : c.due) },
      { header: 'Đã thu', width: 16, value: (c) => c.collected },
      { header: 'Còn nợ', width: 16, value: (c) => (isFeeUnset(c) ? null : c.outstanding) },
      { header: 'Đóng thừa', width: 16, value: (c) => c.overpaid },
      { header: 'Đã thu từ em đã rời lớp', width: 24, value: (c) => c.left_net },
    ],
    rows,
  })
}

const DEBTOR_COLUMNS: ExportColumn<TuitionDebtor>[] = [
  { header: 'Học viên', width: 28, value: (d) => d.full_name },
  { header: 'Lớp', width: 24, value: (d) => d.class_name },
  { header: 'Phải đóng', width: 16, value: (d) => d.due },
  { header: 'Đã đóng', width: 16, value: (d) => d.net },
  { header: 'Còn nợ', width: 16, value: (d) => d.outstanding },
]

export const exportTuitionDebtors = (rows: readonly TuitionDebtor[]) =>
  exportWorkbook({ sheet: 'Còn nợ học phí', fileName: 'con-no-hoc-phi', columns: DEBTOR_COLUMNS, rows })
