import { DataTable, type DataColumn } from '../table/data-table'
import { PercentBar } from './percent-bar'
import { toPercent } from './stats-schema'
import type { StatsPart } from './use-practice-stats-filtered'

const COLUMNS: DataColumn<StatsPart>[] = [
  { key: 'part', header: 'Part', className: 'font-medium', render: (r) => `Part ${r.part}` },
  { key: 'rate', header: 'Tỷ lệ đúng', render: (r) => <PercentBar percent={toPercent(r.correct, r.answered)} /> },
  {
    key: 'count',
    header: 'Đúng / đã trả lời',
    className: 'text-right tabular-nums',
    render: (r) => `${r.correct.toLocaleString('vi-VN')} / ${r.answered.toLocaleString('vi-VN')}`,
  },
]

export function PartAccuracyTable({ rows, stale }: { rows: StatsPart[]; stale: boolean }) {
  return (
    <DataTable
      caption="Tỷ lệ đúng theo Part"
      columns={COLUMNS}
      rows={rows}
      rowKey={(r) => String(r.part)}
      loading={false}
      stale={stale}
      error={null}
      emptyText="Chưa có câu nào được trả lời."
    />
  )
}
