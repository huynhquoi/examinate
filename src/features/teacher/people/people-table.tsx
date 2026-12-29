import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { DataTable, type DataColumn } from '../table/data-table'
import type { RowSelection } from '../table/use-row-selection'
import { PersonActions, type StudentDialog } from './person-actions'
import { personName, selectableId, studentOf, type IssuedPassword, type Person } from './use-people'

const ROLE_LABELS = { admin: 'Quản trị', teacher: 'Giáo viên', student: 'Học viên' } as const

function classOf(person: Person): string {
  if (person.is_orphan) return '—'
  if (person.role === 'student') return person.class_name ?? 'Chưa xếp lớp'
  return person.class_count > 0 ? `Dạy ${person.class_count} lớp` : '—'
}

function NameCell({ person }: { person: Person }) {
  const student = studentOf(person)
  return (
    <>
      {student === null ? (
        <p className="font-medium">{person.full_name ?? '—'}</p>
      ) : (
        <Link
          to={`/admin/students/${student.id}`}
          className="text-primary -my-1.5 inline-block py-1.5 text-sm font-medium hover:underline"
        >
          {student.full_name}
        </Link>
      )}
      <p className="text-muted-foreground text-xs">{person.email ?? 'Chưa có tài khoản'}</p>
    </>
  )
}

type Props = {
  people: Person[] | undefined
  loading: boolean
  stale: boolean
  error: unknown
  sort: { value: string; onChange: (sort: string) => void }
  selection: RowSelection
  onPassword: (issued: IssuedPassword) => void
  onDialog: (dialog: StudentDialog) => void
}

export function PeopleTable({ people, selection, onPassword, onDialog, ...table }: Props) {
  const columns: DataColumn<Person>[] = [
    { key: 'name', header: 'Họ tên', sortKey: 'name', render: (p) => <NameCell person={p} /> },
    {
      key: 'code',
      header: 'Mã HV',
      className: 'text-muted-foreground',
      render: (p) => p.student_code ?? '—',
    },
    {
      key: 'role',
      header: 'Vai trò',
      render: (p) => (
        <div className="flex flex-wrap gap-1.5">
          {p.is_orphan ? 'Thiếu hồ sơ' : p.role !== null && ROLE_LABELS[p.role]}
          {p.is_disabled && <Badge variant="destructive">Đã vô hiệu</Badge>}
        </div>
      ),
    },
    { key: 'class', header: 'Lớp', className: 'text-muted-foreground', render: classOf },
    {
      key: 'created',
      header: 'Ngày tạo',
      sortKey: 'created',
      className: 'text-muted-foreground tabular-nums',
      render: (p) => new Date(p.created_at).toLocaleDateString('vi-VN'),
    },
    {
      key: 'actions',
      header: 'Thao tác',
      className: 'text-right',
      render: (p) => <PersonActions person={p} onPassword={onPassword} onDialog={onDialog} />,
    },
  ]

  return (
    <DataTable
      {...table}
      caption="Danh sách người dùng"
      columns={columns}
      rows={people}
      rowKey={(p) => p.student_id ?? p.user_id ?? ''}
      emptyText="Không có ai khớp bộ lọc."
      selection={{ ...selection, idOf: selectableId, labelOf: personName }}
    />
  )
}
