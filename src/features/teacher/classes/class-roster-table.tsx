import { Link } from 'react-router-dom'
import { StudentActions } from '../components/student-actions'
import { useManageBase } from '../staff-role'
import { DataTable, type DataColumn } from '../table/data-table'
import type { ClassProgressRow } from '../use-classes'

export function ClassRosterTable({ classId, rows }: { classId: string; rows: ClassProgressRow[] }) {
  const base = useManageBase()
  const columns: DataColumn<ClassProgressRow>[] = [
    {
      key: 'name',
      header: 'Họ tên',
      render: (r) => (
        <Link
          to={`${base}/students/${r.student_id}`}
          className="text-primary -my-1.5 inline-block py-1.5 font-medium hover:underline"
        >
          {r.full_name}
        </Link>
      ),
    },
    { key: 'code', header: 'Mã', className: 'text-muted-foreground', render: (r) => r.student_code ?? '—' },
    {
      key: 'email',
      header: 'Tài khoản',
      className: 'text-muted-foreground',
      render: (r) => r.email ?? 'Chưa có tài khoản',
    },
    {
      key: 'actions',
      header: '',
      className: 'w-10 text-right',
      render: (r) => (
        <StudentActions
          student={{
            id: r.student_id,
            full_name: r.full_name,
            student_code: r.student_code,
            email: r.email,
            class_id: classId,
          }}
        />
      ),
    },
  ]
  return (
    <DataTable
      caption="Học viên trong lớp"
      columns={columns}
      rows={rows}
      rowKey={(r) => r.student_id}
      loading={false}
      error={null}
      emptyText="Lớp chưa có học viên. Thêm ở bên dưới."
    />
  )
}
