import { Ellipsis, History, ReceiptText, SlidersHorizontal, Undo2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useManageBase } from '../staff-role'
import { DataTable, type DataColumn } from '../table/data-table'
import { formatVnd } from './format-vnd'
import { tuitionStatus } from './tuition-status'
import type { TuitionStudent } from './use-class-tuition'

export type TuitionAction = 'payment' | 'refund' | 'override' | 'history'

type Props = {
  caption: string
  rows: TuitionStudent[]
  left?: boolean
  onAction: (action: TuitionAction, student: TuitionStudent) => void
}

const MONEY = 'text-right tabular-nums'

export function TuitionStudentTable({ caption, rows, left = false, onAction }: Props) {
  const base = useManageBase()
  const name: DataColumn<TuitionStudent> = {
    key: 'name',
    header: 'Học viên',
    className: 'min-w-36 whitespace-normal',
    render: (s) =>
      left ? (
        <span className="font-medium">{s.full_name}</span>
      ) : (
        <Link to={`${base}/students/${s.student_id}`} className="font-medium hover:underline">
          {s.full_name}
        </Link>
      ),
  }
  const net: DataColumn<TuitionStudent> = { key: 'net', header: 'Đã đóng', className: MONEY, render: (s) => formatVnd(s.net) }
  const actions: DataColumn<TuitionStudent> = {
    key: 'actions',
    header: 'Thao tác',
    className: 'text-right',
    render: (s) => <RowActions student={s} onAction={onAction} />,
  }
  const columns: DataColumn<TuitionStudent>[] = left
    ? [name, net, actions]
    : [
        name,
        { key: 'due', header: 'Phải đóng', className: `${MONEY} whitespace-normal`, render: (s) => <Due student={s} /> },
        net,
        { key: 'outstanding', header: 'Còn nợ', className: MONEY, render: (s) => (s.due === null ? '–' : formatVnd(s.outstanding)) },
        {
          key: 'status',
          header: 'Trạng thái',
          render: (s) => {
            const { label, variant } = tuitionStatus(s)
            return <Badge variant={variant}>{label}</Badge>
          },
        },
        actions,
      ]
  return (
    <DataTable
      caption={caption}
      columns={columns}
      rows={rows}
      rowKey={(s) => s.student_id}
      loading={false}
      error={null}
      emptyText="Lớp chưa có học viên."
    />
  )
}

function Due({ student }: { student: TuitionStudent }) {
  return (
    <>
      <span className="whitespace-nowrap">{student.due === null ? 'Chưa đặt' : formatVnd(student.due)}</span>
      {student.has_override && (
        <span className="text-muted-foreground ml-auto block max-w-56 text-xs break-words">Mức riêng: {student.override_reason}</span>
      )}
    </>
  )
}

function RowActions({ student, onAction }: { student: TuitionStudent; onAction: Props['onAction'] }) {
  return (
    <span className="inline-flex items-center gap-1">
      {student.is_member && (
        <Button size="sm" variant="outline" aria-label={`Ghi đóng cho ${student.full_name}`} onClick={() => onAction('payment', student)}>
          Ghi đóng
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger
          className={buttonVariants({ variant: 'ghost', size: 'icon-sm' })}
          aria-label={`Thao tác học phí với ${student.full_name}`}
        >
          <Ellipsis />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          {!student.is_member && (
            <DropdownMenuItem onSelect={() => onAction('payment', student)}>
              <ReceiptText />
              Ghi đóng
            </DropdownMenuItem>
          )}
          <DropdownMenuItem disabled={student.net <= 0} onSelect={() => onAction('refund', student)}>
            <Undo2 />
            Hoàn tiền
          </DropdownMenuItem>
          {student.is_member && (
            <DropdownMenuItem onSelect={() => onAction('override', student)}>
              <SlidersHorizontal />
              Đặt mức riêng
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => onAction('history', student)}>
            <History />
            Lịch sử
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  )
}
