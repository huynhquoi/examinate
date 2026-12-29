import { Link } from 'react-router-dom'
import { ErrorNote } from '../components/error-note'
import { staffName, useStaffUsers } from '../people/use-people'
import { useIsAdmin, useManageBase } from '../staff-role'
import { DataTable, type DataColumn } from '../table/data-table'
import { useClasses, useClassListStats, type ClassRow } from '../use-classes'
import { ClassActionsMenu } from './class-actions-menu'

type Props = {
  busy: boolean
  onRename: (row: ClassRow) => void
  onReassign: (row: ClassRow) => void
  onDelete: (row: ClassRow) => void
}

export function ClassesTable({ busy, onRename, onReassign, onDelete }: Props) {
  const base = useManageBase()
  const isAdmin = useIsAdmin()
  const classes = useClasses()
  const stats = useClassListStats()
  const staff = useStaffUsers(isAdmin)
  const teacherNames = new Map((staff.data ?? []).map((u) => [u.user_id, staffName(u)]))

  const activity = (row: ClassRow) => {
    if (!stats.data) return stats.isPending ? '…' : '—'
    const found = stats.data.get(row.id)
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
    ...(isAdmin
      ? [
          {
            key: 'teacher',
            header: 'Giáo viên',
            render: (c: ClassRow) => teacherNames.get(c.teacherId) ?? (staff.isPending ? '…' : '—'),
          },
        ]
      : []),
    { key: 'size', header: 'Sĩ số', className: 'text-right tabular-nums', render: (c) => c.studentCount },
    { key: 'activity', header: '7 ngày qua', className: 'text-muted-foreground', render: activity },
    {
      key: 'actions',
      header: '',
      className: 'w-10 text-right',
      render: (c) => (
        <ClassActionsMenu
          row={c}
          disabled={busy}
          onRename={() => onRename(c)}
          onReassign={isAdmin ? () => onReassign(c) : undefined}
          onDelete={() => onDelete(c)}
        />
      ),
    },
  ]

  return (
    <>
      <ErrorNote error={stats.error} fallback="Không tải được hoạt động 7 ngày của các lớp." />
      <DataTable
        caption="Danh sách lớp"
        columns={columns}
        rows={classes.data}
        rowKey={(c) => c.id}
        loading={classes.isPending}
        error={classes.error}
        emptyText="Chưa có lớp nào. Tạo lớp rồi thêm học viên vào."
      />
    </>
  )
}
