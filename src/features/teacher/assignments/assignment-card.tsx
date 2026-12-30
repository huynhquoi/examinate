import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { useManageBase } from '../staff-role'
import { AssignmentMenu, type AssignmentAction } from './assignment-actions'
import { assignmentScope, formatDateTime } from './assignment-status'
import type { AssignmentRow } from './use-assignments'

type Props = { row: AssignmentRow; showClass: boolean; onAction: (action: AssignmentAction) => void }

export function AssignmentCard({ row, showClass, onAction }: Props) {
  const base = useManageBase()
  const finished = row.done_count + row.late_count
  const percent = row.student_count === 0 ? 0 : (finished / row.student_count) * 100
  const closed = new Date(row.due_at) < new Date()

  return (
    <li className="border-border bg-card flex flex-col gap-3 rounded-xl border-[1.5px] p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <Link
            to={`${base}/classes/${row.class_id}/assignments/${row.id}`}
            className="block font-semibold break-words hover:underline pointer-coarse:py-2"
          >
            {row.target_name}
          </Link>
          <p className="text-muted-foreground text-xs">{assignmentScope(row)}</p>
          {showClass && <p className="text-muted-foreground text-xs break-words">Lớp {row.class_name}</p>}
        </div>
        <AssignmentMenu name={row.target_name} onAction={onAction} />
      </div>
      {row.target_hidden && <Badge variant="muted">Đang ẩn, học viên không thấy</Badge>}
      <div className="mt-auto space-y-1.5 text-sm">
        <p className="tabular-nums">
          {closed ? 'Đã hết hạn' : 'Hạn'} {formatDateTime(row.due_at)}
        </p>
        <div aria-hidden className="bg-muted h-2 overflow-hidden rounded-full">
          <div className="bg-primary h-full rounded-full" style={{ width: `${percent}%` }} />
        </div>
        <p className="tabular-nums">
          {finished}/{row.student_count} đã xong
          {row.late_count > 0 && <span className="text-muted-foreground"> · {row.late_count} em trễ</span>}
        </p>
      </div>
    </li>
  )
}
