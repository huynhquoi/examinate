import { exportWorkbook, type ExportColumn } from '../export-workbook'
import { formatDateTime, STATUS_BADGE } from './assignment-status'
import type { AssignmentDetail, AssignmentProgressRow } from './use-assignments'

type Column = ExportColumn<AssignmentProgressRow>

const COMMON: Column[] = [
  { header: 'Họ tên', width: 28, value: (r) => r.full_name },
  { header: 'Mã học viên', width: 14, value: (r) => r.student_code },
  { header: 'Trạng thái', width: 26, value: (r) => STATUS_BADGE[r.status].label },
  { header: 'Lúc nộp', width: 20, value: (r) => (r.completed_at === null ? null : formatDateTime(r.completed_at)) },
]

function resultColumns({ kind, parts }: AssignmentDetail): Column[] {
  if (kind === 'vocab_book') return [{ header: 'Số từ đã học', width: 14, value: (r) => r.words_learned }]
  if (parts === null) return [{ header: 'Điểm', width: 10, value: (r) => r.total_score }]
  return [
    { header: 'Số câu đúng', width: 14, value: (r) => r.correct },
    { header: 'Tổng số câu', width: 14, value: (r) => r.question_count },
  ]
}

export const exportResults = (detail: AssignmentDetail, rows: readonly AssignmentProgressRow[]) =>
  exportWorkbook({
    sheet: 'Kết quả',
    fileName: `ket-qua-${detail.class_name}-${detail.target_name}`,
    columns: [...COMMON, ...resultColumns(detail)],
    rows,
  })
