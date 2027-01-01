import { Link } from 'react-router-dom'
import { useManageBase } from '../staff-role'
import { DataTable, type DataColumn } from '../table/data-table'
import { formatVnd } from './format-vnd'
import type { TuitionDebtor } from './use-tuition-overview'

const MONEY = 'text-right tabular-nums'

export function TuitionDebtorTable({ rows, listKey }: { rows: TuitionDebtor[]; listKey: string }) {
  const base = useManageBase()
  const columns: DataColumn<TuitionDebtor>[] = [
    {
      key: 'name',
      header: 'Học viên',
      className: 'min-w-36 whitespace-normal',
      render: (d) => (
        <Link to={`${base}/students/${d.student_id}`} className="font-medium hover:underline">
          {d.full_name}
        </Link>
      ),
    },
    {
      key: 'class',
      header: 'Lớp',
      className: 'min-w-32 whitespace-normal',
      render: (d) => (
        <Link to={`${base}/classes/${d.class_id}?tab=tuition`} className="text-primary hover:underline">
          {d.class_name}
        </Link>
      ),
    },
    { key: 'due', header: 'Phải đóng', className: MONEY, render: (d) => formatVnd(d.due) },
    { key: 'net', header: 'Đã đóng', className: MONEY, render: (d) => formatVnd(d.net) },
    { key: 'outstanding', header: 'Còn nợ', className: `${MONEY} font-semibold`, render: (d) => formatVnd(d.outstanding) },
  ]
  return (
    <DataTable
      caption="Học viên còn nợ học phí"
      columns={columns}
      rows={rows}
      rowKey={(d) => `${d.class_id}:${d.student_id}`}
      loading={false}
      error={null}
      emptyText="Không ai còn nợ học phí."
      stickyHeader={{ listKey }}
    />
  )
}
