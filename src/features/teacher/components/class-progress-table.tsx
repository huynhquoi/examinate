import { Link } from 'react-router-dom'
import { FilterChip } from '@/components/filter-chip'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { isInactive } from '../classes/class-activity'
import { useManageBase } from '../staff-role'
import type { TableSchema } from '../table/table-params'
import { useTableParams } from '../table/use-table-params'
import type { ClassProgressRow } from '../use-classes'

const formatDay = (iso: string | null) => (iso === null ? 'Chưa học' : new Date(iso).toLocaleDateString('vi-VN'))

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
  if (rows.length === 0) {
    return <p className="text-muted-foreground py-6 text-center text-sm">Lớp chưa có học viên.</p>
  }
  const current = FILTERS.find((f) => f.value === state.filters.filter) ?? FILTERS[0]
  const shown = rows.filter(current.match)
  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Lọc học viên" className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <FilterChip key={f.label} active={f === current} onClick={() => update({ filters: { filter: f.value } })}>
            {f.label} ({rows.filter(f.match).length})
          </FilterChip>
        ))}
      </div>
      <div className="overflow-x-auto rounded-xl border-[1.5px] border-border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Họ tên</TableHead>
              <TableHead>Học gần nhất</TableHead>
              <TableHead className="text-right">Bài quá hạn</TableHead>
              <TableHead className="text-right">Full test</TableHead>
              <TableHead className="text-right">Điểm cao nhất</TableHead>
              <TableHead className="text-right">Điểm gần nhất</TableHead>
              <TableHead className="text-right">Lượt theo Part</TableHead>
              <TableHead className="text-right">Câu luyện tập</TableHead>
              <TableHead className="text-right">Nghe điền từ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.length === 0 && (
              <TableRow>
                <TableCell colSpan={9} className="text-muted-foreground py-6 text-center">
                  Không có học viên nào khớp bộ lọc.
                </TableCell>
              </TableRow>
            )}
            {shown.map((r) => (
              <TableRow key={r.student_id}>
                <TableCell>
                  <Link
                    to={`${base}/students/${r.student_id}`}
                    className="-my-1.5 inline-block py-1.5 text-sm font-medium text-primary hover:underline"
                  >
                    {r.full_name}
                  </Link>
                  <p className="text-xs text-muted-foreground">{r.email ?? 'Chưa có tài khoản'}</p>
                </TableCell>
                <TableCell className="text-muted-foreground">{formatDay(r.last_activity_at)}</TableCell>
                <TableCell className={cn('text-right tabular-nums', r.overdue_assignments > 0 && 'text-destructive font-medium')}>
                  {r.overdue_assignments}
                </TableCell>
                <TableCell className="text-right tabular-nums">{r.full_tests}</TableCell>
                <TableCell className="text-right tabular-nums">{r.best_total ?? '—'}</TableCell>
                <TableCell className="text-right tabular-nums">{r.latest_total ?? '—'}</TableCell>
                <TableCell className="text-right tabular-nums">{r.part_attempts}</TableCell>
                <TableCell className="text-right tabular-nums">{r.study_answered}</TableCell>
                <TableCell className="text-right tabular-nums">{r.dictation_attempts}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
