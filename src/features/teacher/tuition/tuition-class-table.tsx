import { Link } from 'react-router-dom'
import { useManageBase } from '../staff-role'
import { DataTable, type DataColumn } from '../table/data-table'
import { formatVnd } from './format-vnd'
import { isFeeUnset, type TuitionClass } from './use-tuition-overview'

const MONEY = 'text-right tabular-nums'

type Props = { rows: TuitionClass[]; teacherName: ((teacherId: string) => string) | null }

export function TuitionClassTable({ rows, teacherName }: Props) {
  const base = useManageBase()
  const teacher: DataColumn<TuitionClass>[] = teacherName
    ? [{ key: 'teacher', header: 'Giáo viên', render: (c) => teacherName(c.teacher_id) }]
    : []
  const columns: DataColumn<TuitionClass>[] = [
    {
      key: 'name',
      header: 'Lớp',
      className: 'min-w-32 whitespace-normal',
      render: (c) => (
        <Link to={`${base}/classes/${c.class_id}?tab=tuition`} className="text-primary font-medium hover:underline">
          {c.class_name}
        </Link>
      ),
    },
    ...teacher,
    { key: 'state', header: 'Trạng thái', render: (c) => (c.ended_at === null ? 'Đang dạy' : 'Đã kết thúc') },
    { key: 'size', header: 'Sĩ số', className: MONEY, render: (c) => c.member_count },
    { key: 'due', header: 'Phải thu', className: MONEY, render: (c) => <Due row={c} /> },
    { key: 'collected', header: 'Đã thu', className: MONEY, render: (c) => formatVnd(c.collected) },
    { key: 'outstanding', header: 'Còn nợ', className: MONEY, render: (c) => (isFeeUnset(c) ? '–' : formatVnd(c.outstanding)) },
  ]
  return (
    <DataTable
      caption="Học phí từng lớp"
      columns={columns}
      rows={rows}
      rowKey={(c) => c.class_id}
      loading={false}
      error={null}
      emptyText="Chưa có lớp nào."
    />
  )
}

function Due({ row }: { row: TuitionClass }) {
  if (isFeeUnset(row)) return 'Chưa đặt'
  return (
    <>
      {formatVnd(row.due)}
      {row.unset_count > 0 && <span className="text-muted-foreground block text-xs">{row.unset_count} em chưa có mức</span>}
    </>
  )
}
