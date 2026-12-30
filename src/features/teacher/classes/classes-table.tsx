import { Link } from 'react-router-dom'
import { useManageBase } from '../staff-role'
import { DataTable, type DataColumn } from '../table/data-table'
import type { ClassRow, ClassStats } from '../use-classes'
import { ClassSettingsMenu } from './class-settings-menu'

type Props = {
  rows: ClassRow[]
  stats: Map<string, ClassStats> | undefined
  statsLoading: boolean
  teacherName: ((teacherId: string) => string) | null
}

export function ClassesTable({ rows, stats, statsLoading, teacherName }: Props) {
  const base = useManageBase()

  const activity = (row: ClassRow) => {
    if (!stats) return statsLoading ? '…' : '—'
    const found = stats.get(row.id)
    if (!found || found.active_students === 0) return 'Chưa có'
    return `${found.active_students} em học, ${found.submissions} bài nộp`
  }

  const columns: DataColumn<ClassRow>[] = [
    {
      key: 'name',
      header: 'Lớp',
      className: 'min-w-32 whitespace-normal',
      render: (c) => (
        <Link
          to={`${base}/classes/${c.id}`}
          className="text-primary -my-1.5 inline-block py-1.5 font-medium hover:underline"
        >
          {c.name}
        </Link>
      ),
    },
    ...(teacherName
      ? [
          {
            key: 'teacher',
            header: 'Giáo viên',
            render: (c: ClassRow) => teacherName(c.teacherId),
          },
        ]
      : []),
    {
      key: 'size',
      header: 'Sĩ số',
      className: 'text-right tabular-nums',
      render: (c) => stats?.get(c.id)?.student_count ?? c.studentCount,
    },
    { key: 'activity', header: '7 ngày qua', className: 'text-muted-foreground', render: activity },
    {
      key: 'actions',
      header: '',
      className: 'w-10 text-right',
      render: (c) => <ClassSettingsMenu row={c} />,
    },
  ]

  return (
    <DataTable
      caption="Danh sách lớp"
      columns={columns}
      rows={rows}
      rowKey={(c) => c.id}
      loading={false}
      error={null}
      emptyText="Không có lớp nào."
    />
  )
}
