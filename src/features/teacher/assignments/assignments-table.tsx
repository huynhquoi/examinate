import { CalendarClock, Ellipsis, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { DataTable, type DataColumn } from '../table/data-table'
import { assignmentScope, formatDateTime } from './assignment-status'
import type { AssignmentRow } from './use-assignments'

export type AssignmentAction = 'progress' | 'due' | 'delete'

type Props = {
  rows: AssignmentRow[] | undefined
  loading: boolean
  stale: boolean
  error: unknown
  emptyText: string
  showClass: boolean
  onAction: (action: AssignmentAction, row: AssignmentRow) => void
}

export function AssignmentsTable({ showClass, onAction, ...table }: Props) {
  const columns: DataColumn<AssignmentRow>[] = [
    {
      key: 'target',
      header: 'Bài giao',
      render: (r) => (
        <div className="min-w-40 whitespace-normal">
          <button
            type="button"
            className="text-left font-medium hover:underline pointer-coarse:min-h-11"
            onClick={() => onAction('progress', r)}
          >
            {r.target_name}
          </button>
          <p className="text-muted-foreground text-xs">{assignmentScope(r)}</p>
          {r.target_hidden && <Badge variant="muted">Đang ẩn, học viên không thấy</Badge>}
        </div>
      ),
    },
    ...(showClass ? [{ key: 'class', header: 'Lớp', render: (r: AssignmentRow) => r.class_name }] : []),
    {
      key: 'due',
      header: 'Hạn nộp',
      render: (r) => (
        <>
          <span className="tabular-nums">{formatDateTime(r.due_at)}</span>
          {new Date(r.due_at) < new Date() && <p className="text-muted-foreground text-xs">Đã hết hạn</p>}
        </>
      ),
    },
    {
      key: 'done',
      header: 'Đã xong',
      render: (r) => (
        <>
          <span className="tabular-nums">
            {r.done_count + r.late_count}/{r.student_count}
          </span>
          {r.late_count > 0 && <p className="text-muted-foreground text-xs">{r.late_count} em trễ</p>}
        </>
      ),
    },
    {
      key: 'actions',
      header: 'Thao tác',
      className: 'text-right',
      render: (r) => (
        <DropdownMenu>
          <DropdownMenuTrigger
            className={buttonVariants({ variant: 'ghost', size: 'icon-sm' })}
            aria-label={`Thao tác với bài giao ${r.target_name}`}
          >
            <Ellipsis />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => onAction('due', r)}>
              <CalendarClock />
              Đổi hạn nộp
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onSelect={() => onAction('delete', r)}>
              <Trash2 />
              Xoá bài giao
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ]
  return <DataTable caption="Danh sách bài giao" columns={columns} rowKey={(r) => r.id} {...table} />
}
