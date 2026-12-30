import type { ClassProgressRow } from '../use-classes'

const COLUMNS: { header: string; width: number; value: (r: ClassProgressRow) => string | number | null }[] = [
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

const fileStamp = () => {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export async function exportStudents(className: string, rows: readonly ClassProgressRow[]) {
  const { default: ExcelJS } = await import('exceljs')
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('Học viên')
  sheet.columns = COLUMNS.map(({ header, width }) => ({ header, width }))
  sheet.getRow(1).font = { bold: true }
  for (const row of rows) sheet.addRow(COLUMNS.map((c) => c.value(row)))

  const url = URL.createObjectURL(new Blob([await workbook.xlsx.writeBuffer()]))
  const a = document.createElement('a')
  a.href = url
  a.download = `hoc-vien-${className.replace(/[\\/:*?"<>|]+/g, '-')}-${fileStamp()}.xlsx`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
