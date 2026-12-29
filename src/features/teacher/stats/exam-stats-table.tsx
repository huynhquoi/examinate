import { Link } from 'react-router-dom'
import { useIsAdmin } from '../staff-role'
import { DataTable, type DataColumn } from '../table/data-table'
import type { StatsExam } from './use-practice-stats-filtered'

const NUMBER_CLASS = 'text-right tabular-nums'

const COUNT_COLUMNS: DataColumn<StatsExam>[] = [
  { key: 'attempts', header: 'Lượt nộp', className: NUMBER_CLASS, render: (r) => r.attempts },
  { key: 'students', header: 'Học viên', className: NUMBER_CLASS, render: (r) => r.students },
  { key: 'full', header: 'Full test', className: NUMBER_CLASS, render: (r) => r.fullTests },
  { key: 'avg', header: 'Điểm TB full test', className: NUMBER_CLASS, render: (r) => r.avgTotal ?? '—' },
]

export function ExamStatsTable({ rows, stale }: { rows: StatsExam[]; stale: boolean }) {
  const isAdmin = useIsAdmin()
  const title: DataColumn<StatsExam> = {
    key: 'title',
    header: 'Đề',
    className: 'min-w-40 whitespace-normal font-medium',
    render: (r) =>
      isAdmin ? (
        <Link to={`/admin/exams/${r.examId}/edit`} className="-my-1.5 inline-block py-1.5 hover:underline">
          {r.title}
        </Link>
      ) : (
        r.title
      ),
  }
  return (
    <DataTable
      caption="Lượt nộp theo đề"
      columns={[title, ...COUNT_COLUMNS]}
      rows={rows}
      rowKey={(r) => r.examId}
      loading={false}
      stale={stale}
      error={null}
      emptyText="Chưa có lượt nộp nào."
    />
  )
}
