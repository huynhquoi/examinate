import { Columns3 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { FilterChip } from '@/components/filter-chip'
import { buttonVariants } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { isInactive } from '../classes/class-activity'
import { progressCells } from '../classes/progress-cells'
import { PROGRESS_COLUMNS, useProgressColumns } from '../classes/progress-columns'
import { useManageBase } from '../staff-role'
import { DataTable, type DataColumn } from '../table/data-table'
import type { TableSchema } from '../table/table-params'
import { useTableParams } from '../table/use-table-params'
import type { ClassProgressRow } from '../use-classes'

const FILTERS: { value: string | null; label: string; match: (r: ClassProgressRow) => boolean }[] = [
  { value: null, label: 'Tất cả', match: () => true },
  { value: 'inactive', label: 'Chưa học 7 ngày', match: (r) => isInactive(r.last_activity_at) },
  { value: 'overdue', label: 'Có bài quá hạn', match: (r) => r.overdue_assignments > 0 },
]

const PROGRESS_SCHEMA: TableSchema<'filter'> = {
  filters: { filter: (v) => FILTERS.some((f) => f.value === v) },
  sorts: [],
  defaultSort: '',
}

export function ClassProgressTable({ rows }: { rows: ClassProgressRow[] }) {
  const base = useManageBase()
  const { state, update } = useTableParams(PROGRESS_SCHEMA)
  const { visible, toggle } = useProgressColumns()
  if (rows.length === 0) {
    return <p className="text-muted-foreground py-6 text-center text-sm">Lớp chưa có học viên.</p>
  }
  const current = FILTERS.find((f) => f.value === state.filters.filter) ?? FILTERS[0]
  const columns: DataColumn<ClassProgressRow>[] = [
    {
      key: 'name',
      header: 'Họ tên',
      render: (r) => (
        <>
          <Link
            to={`${base}/students/${r.student_id}`}
            className="-my-1.5 inline-block py-1.5 text-sm font-medium text-primary hover:underline"
          >
            {r.full_name}
          </Link>
          <p className="text-xs text-muted-foreground">{r.email ?? 'Chưa có tài khoản'}</p>
        </>
      ),
    },
    ...progressCells(visible),
    {
      key: 'report',
      header: 'Báo cáo',
      render: (r) => (
        <Link
          to={`${base}/students/${r.student_id}?tab=reports`}
          aria-label={`Báo cáo của ${r.full_name}`}
          className={buttonVariants({ variant: 'outline', size: 'sm' })}
        >
          Báo cáo
        </Link>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Lọc học viên" className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <FilterChip key={f.label} active={f === current} onClick={() => update({ filters: { filter: f.value } })}>
              {f.label} ({rows.filter(f.match).length})
            </FilterChip>
          ))}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'ml-auto')}>
            <Columns3 aria-hidden />
            Chọn cột
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {PROGRESS_COLUMNS.map((c) => (
              <DropdownMenuCheckboxItem
                key={c.key}
                checked={visible.includes(c.key)}
                onCheckedChange={() => toggle(c.key)}
                onSelect={(e) => e.preventDefault()}
              >
                {c.label}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <DataTable
        caption="Tiến độ học viên"
        columns={columns}
        rows={rows.filter(current.match)}
        rowKey={(r) => r.student_id}
        loading={false}
        error={null}
        emptyText="Không có học viên nào khớp bộ lọc."
      />
      {visible.includes('assignments') && (
        <p className="text-muted-foreground text-xs">
          Bài giao tính trên mọi bài đang giao cho lớp, kể cả bài giao trước khi em vào lớp và bài còn hạn.
        </p>
      )}
    </div>
  )
}
