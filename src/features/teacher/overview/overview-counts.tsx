import { Link } from 'react-router-dom'
import type { AdminOverview } from './use-admin-overview'

export function OverviewCounts({ counts }: { counts: AdminOverview['counts'] }) {
  const tiles = [
    {
      to: '/admin/exams',
      label: 'Đề thi',
      value: counts.exams,
      note: counts.hiddenExams > 0 ? `${counts.hiddenExams} đề đang ẩn` : 'Không đề nào đang ẩn',
    },
    { to: '/admin/users?role=student', label: 'Học viên', value: counts.students, note: 'Không tính giáo viên' },
    { to: '/admin/classes', label: 'Lớp học', value: counts.classes, note: 'Của mọi giáo viên' },
    {
      to: '/admin/practice',
      label: 'Bài Thi thử đã nộp',
      value: counts.submissions7d,
      note: '7 ngày qua. Bấm để xem bảng điểm mọi thời gian',
    },
  ]
  return (
    <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {tiles.map((tile) => (
        <li key={tile.to}>
          <Link
            to={tile.to}
            className="border-border bg-card hover:bg-accent focus-visible:ring-ring/50 block h-full rounded-xl border-[1.5px] p-4 transition-colors outline-none focus-visible:ring-2"
          >
            <span className="text-muted-foreground block text-sm font-medium">{tile.label}</span>
            <span className="block py-1 text-3xl font-bold tabular-nums">{tile.value.toLocaleString('vi-VN')}</span>
            <span className="text-muted-foreground block text-xs">{tile.note}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
