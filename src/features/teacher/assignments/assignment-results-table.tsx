import { Link } from 'react-router-dom'
import { FilterChip } from '@/components/filter-chip'
import { Badge } from '@/components/ui/badge'
import { useManageBase } from '../staff-role'
import { DataTable, type DataColumn } from '../table/data-table'
import type { TableSchema } from '../table/table-params'
import { useTableParams } from '../table/use-table-params'
import { formatDateTime, STATUS_BADGE } from './assignment-status'
import type { AssignmentDetail, AssignmentProgressRow } from './use-assignments'

const FILTERS: { value: string | null; label: string; match: (r: AssignmentProgressRow) => boolean }[] = [
  { value: null, label: 'Tất cả', match: () => true },
  { value: 'done', label: 'Đúng hạn', match: (r) => r.status === 'done' },
  { value: 'late', label: 'Trễ', match: (r) => r.status === 'late' },
  { value: 'todo', label: 'Chưa làm', match: (r) => r.status !== 'done' && r.status !== 'late' },
]

const RESULTS_SCHEMA: TableSchema<'status'> = {
  filters: { status: (v) => FILTERS.some((f) => f.value === v) },
  sorts: [],
  defaultSort: '',
}

function resultText(r: AssignmentProgressRow, newWords: number | null): string {
  if (r.total_score !== null) return `${r.total_score} điểm`
  if (r.correct !== null) return `${r.correct}/${r.question_count} câu đúng`
  if (r.words_learned !== null) return `${r.words_learned}/${newWords} từ`
  return '—'
}

export function AssignmentResultsTable({ detail, rows }: { detail: AssignmentDetail; rows: AssignmentProgressRow[] }) {
  const base = useManageBase()
  const { state, update } = useTableParams(RESULTS_SCHEMA)
  if (rows.length === 0) {
    return <p className="text-muted-foreground py-6 text-center text-sm">Lớp chưa có học viên.</p>
  }
  const current = FILTERS.find((f) => f.value === state.filters.status) ?? FILTERS[0]
  const linkClass = '-my-1.5 inline-block py-1.5 text-sm font-medium text-primary hover:underline'

  const columns: DataColumn<AssignmentProgressRow>[] = [
    {
      key: 'name',
      header: 'Họ tên',
      render: (r) => (
        <>
          <Link to={`${base}/students/${r.student_id}`} className={linkClass}>
            {r.full_name}
          </Link>
          {r.student_code !== null && <p className="text-muted-foreground text-xs">{r.student_code}</p>}
        </>
      ),
    },
    {
      key: 'status',
      header: 'Trạng thái',
      render: (r) => <Badge variant={STATUS_BADGE[r.status].variant}>{STATUS_BADGE[r.status].label}</Badge>,
    },
    {
      key: 'completed',
      header: detail.kind === 'exam' ? 'Nộp lúc' : 'Xong lúc',
      className: 'tabular-nums',
      render: (r) => (r.completed_at === null ? '—' : formatDateTime(r.completed_at)),
    },
    {
      key: 'result',
      header: 'Kết quả',
      className: 'text-right tabular-nums',
      render: (r) =>
        r.attempt_id === null ? (
          resultText(r, detail.new_words)
        ) : (
          <Link
            to={`${base}/students/${r.student_id}/practice/${r.attempt_id}`}
            aria-label={`Xem bài làm của ${r.full_name}: ${resultText(r, detail.new_words)}`}
            className={linkClass}
          >
            {resultText(r, detail.new_words)}
          </Link>
        ),
    },
  ]

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Lọc theo trạng thái" className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <FilterChip key={f.label} active={f === current} onClick={() => update({ filters: { status: f.value } })}>
            {f.label} ({rows.filter(f.match).length})
          </FilterChip>
        ))}
      </div>
      <DataTable
        caption={`Kết quả bài giao ${detail.target_name}`}
        columns={columns}
        rows={rows.filter(current.match)}
        rowKey={(r) => r.student_id}
        loading={false}
        error={null}
        emptyText="Không có học viên nào khớp bộ lọc."
      />
    </div>
  )
}
