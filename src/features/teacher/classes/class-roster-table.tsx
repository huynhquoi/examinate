import { Link } from 'react-router-dom'
import { StudentActions, type StudentDialogKind } from '../components/student-actions'
import { useManageBase } from '../staff-role'
import { DataTable, type DataColumn } from '../table/data-table'
import type { RowSelection } from '../table/use-row-selection'
import type { ClassProgressRow } from '../use-classes'
import type { StudentSummary } from '../use-students'

type Props = {
  classId: string
  rows: ClassProgressRow[]
  emptyText: string
  selection: RowSelection
  onDialog: (kind: StudentDialogKind, student: StudentSummary) => void
}

export function ClassRosterTable({ classId, rows, emptyText, selection, onDialog }: Props) {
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
      render: (r) => {
        const student = {
          id: r.student_id,
          full_name: r.full_name,
          student_code: r.student_code,
          email: r.email,
          class_id: classId,
        }
        return <StudentActions student={student} onOpen={(kind) => onDialog(kind, student)} />
      },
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
      emptyText={emptyText}
      selection={{ ...selection, idOf: (r) => r.student_id, labelOf: (r) => r.full_name }}
    />
  )
}
