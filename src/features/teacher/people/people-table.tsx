import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { DataTable, type DataColumn } from '../table/data-table'
import type { RowSelection } from '../table/use-row-selection'
import { PersonActions, type StudentDialog } from './person-actions'
import { STATUS_BADGES, STATUS_LABELS } from './people-status'
import { personName, selectableId, studentOf, type IssuedPassword, type Person } from './use-people'

const ROLE_LABELS = { admin: 'Quản trị', teacher: 'Giáo viên', student: 'Học viên' } as const
const ROLE_BADGES = { admin: 'default', teacher: 'listening', student: 'muted' } as const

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
      {person.email !== null && <p className="text-muted-foreground text-xs">{person.email}</p>}
    </>
  )
}

type Props = {
  people: Person[] | undefined
  listKey: string
  loading: boolean
  stale: boolean
  error: unknown
  sort: { value: string; onChange: (sort: string) => void }
  selection: RowSelection
  onPassword: (issued: IssuedPassword) => void
  onDialog: (dialog: StudentDialog) => void
}

export function PeopleTable({ people, listKey, selection, onPassword, onDialog, ...table }: Props) {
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
      render: (p) =>
        p.role === null || p.is_orphan ? (
          '—'
        ) : (
          <Badge variant={ROLE_BADGES[p.role]}>{ROLE_LABELS[p.role]}</Badge>
        ),
    },
    {
      key: 'status',
      header: 'Trạng thái',
      render: (p) => <Badge variant={STATUS_BADGES[p.status]}>{STATUS_LABELS[p.status]}</Badge>,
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
      stickyHeader={{ listKey }}
      emptyText="Không có ai khớp bộ lọc."
      selection={{ ...selection, idOf: selectableId, labelOf: personName }}
    />
  )
}
