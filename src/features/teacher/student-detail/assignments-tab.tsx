import { Badge } from '@/components/ui/badge'
import { assignmentScope, formatDateTime, STATUS_BADGE } from '../assignments/assignment-status'
import { DataTable, type DataColumn } from '../table/data-table'
import { useStudentAssignments, type StudentAssignment } from './use-student-detail'

const COLUMNS: readonly DataColumn<StudentAssignment>[] = [
  {
    key: 'title',
    header: 'Bài giao',
    render: (a) => (
      <>
        <span className="flex flex-wrap items-center gap-2 font-medium">
          {a.title}
          {a.is_hidden && <Badge variant="muted">Đang ẩn</Badge>}
        </span>
        <span className="text-muted-foreground block text-xs">
          {assignmentScope(a)}
          {a.kind === 'vocab_book' && a.words_learned !== null && ` · đã học ${a.words_learned}`}
        </span>
      </>
    ),
  },
  { key: 'due', header: 'Hạn', className: 'tabular-nums', render: (a) => formatDateTime(a.due_at) },
  {
    key: 'status',
    header: 'Trạng thái',
    render: (a) => <Badge variant={STATUS_BADGE[a.status].variant}>{STATUS_BADGE[a.status].label}</Badge>,
  },
  {
    key: 'completed',
    header: 'Xong lúc',
    className: 'text-muted-foreground tabular-nums',
    render: (a) => (a.completed_at ? formatDateTime(a.completed_at) : '—'),
  },
]

export function AssignmentsTab({ studentId, noClass }: { studentId: string; noClass: boolean }) {
  const assignments = useStudentAssignments(studentId)

  return (
    <div className="space-y-3">
      <p className="text-muted-foreground text-xs">Chỉ gồm bài giao của lớp em đang học.</p>
      <DataTable
        caption="Bài giao của học viên"
        columns={COLUMNS}
        rows={assignments.data}
        rowKey={(a) => a.id}
        loading={assignments.isPending}
        error={assignments.error}
        emptyText={noClass ? 'Em chưa xếp lớp nên chưa có bài giao.' : 'Chưa có bài giao nào.'}
      />
    </div>
  )
}
