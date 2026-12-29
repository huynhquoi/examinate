import { DataTable, type DataColumn } from '../table/data-table'
import { PercentBar } from './percent-bar'
import { toPercent } from './stats-schema'
import type { WrongRow } from './use-practice-stats-filtered'

const HIGH_WRONG_PERCENT = 70

type Props = {
  rows: WrongRow[] | undefined
  loading: boolean
  stale: boolean
  error: unknown
  minAnswered: number
  onOpen: (row: WrongRow) => void
}

export function WrongRateTable({ rows, loading, stale, error, minAnswered, onOpen }: Props) {
  const columns: DataColumn<WrongRow>[] = [
    {
      key: 'question',
      header: 'Câu',
      render: (r) => (
        <button
          type="button"
          onClick={() => onOpen(r)}
          aria-label={`Xem lựa chọn câu ${r.question_no}, ${r.exam_title}`}
          className="text-primary focus-visible:ring-ring/50 -my-1.5 rounded-sm py-1.5 font-medium tabular-nums outline-none hover:underline focus-visible:ring-2 pointer-coarse:min-h-11"
        >
          Câu {r.question_no}
        </button>
      ),
    },
    { key: 'part', header: 'Part', render: (r) => r.part },
    { key: 'exam', header: 'Đề', className: 'min-w-40 whitespace-normal', render: (r) => r.exam_title },
    {
      key: 'rate',
      header: 'Tỷ lệ sai',
      render: (r) => {
        const percent = toPercent(r.wrong, r.answered)
        return <PercentBar percent={percent} warn={percent >= HIGH_WRONG_PERCENT} />
      },
    },
    {
      key: 'count',
      header: 'Sai / đã trả lời',
      className: 'text-right tabular-nums',
      render: (r) => `${r.wrong} / ${r.answered}`,
    },
    { key: 'skipped', header: 'Bỏ qua', className: 'text-right tabular-nums', render: (r) => r.skipped },
  ]
  return (
    <DataTable
      caption="Câu hay sai"
      columns={columns}
      rows={rows}
      rowKey={(r) => `${r.exam_id}-${r.question_no}`}
      loading={loading}
      stale={stale}
      error={error}
      emptyText={`Chưa đủ ${minAnswered} lượt trả lời cho câu nào bị sai. Hạ ngưỡng lượt hoặc chọn khoảng thời gian dài hơn.`}
    />
  )
}
