import { ClipboardCheck, Percent, TrendingUp, Trophy, type LucideIcon } from 'lucide-react'
import { MIN_ANSWERED, toPercent } from '../stats/stats-schema'
import type { StudentOverview } from './use-student-detail'

type Tile = { label: string; icon: LucideIcon; value: string; note: string }

const NO_FULL_TEST = 'Chưa nộp lượt cả đề nào'

function progressTile(trend: StudentOverview['trend']): Pick<Tile, 'value' | 'note'> {
  const last = trend.at(-1)
  const previous = trend.at(-2)
  if (!last) return { value: '—', note: NO_FULL_TEST }
  if (!previous) return { value: '—', note: 'Mới có một lượt cả đề, chưa so sánh được' }
  const change = last.total - previous.total
  return {
    value: change > 0 ? `+${change}` : change < 0 ? `−${-change}` : '0',
    note: `So với lượt cả đề trước (${previous.total} điểm)`,
  }
}

export function OverviewTiles({ data }: { data: StudentOverview }) {
  const last = data.trend.at(-1)
  const total = data.parts.reduce((sum, p) => sum + p.total, 0)
  const correct = data.parts.reduce((sum, p) => sum + p.correct, 0)
  const enough = total >= MIN_ANSWERED
  const tiles: Tile[] = [
    {
      label: 'Điểm gần nhất',
      icon: Trophy,
      value: last ? String(last.total) : '—',
      note: last ? `Nghe ${last.listening} · Đọc ${last.reading}` : NO_FULL_TEST,
    },
    {
      label: 'Tỷ lệ đúng',
      icon: Percent,
      value: enough ? `${toPercent(correct, total)}%` : '—',
      note: enough
        ? `${correct}/${total} câu, tính cả câu bỏ trống`
        : `Chưa đủ dữ liệu, cần ít nhất ${MIN_ANSWERED} câu`,
    },
    {
      label: 'Bài thi thử đã nộp',
      icon: ClipboardCheck,
      value: String(data.submitted),
      note: `${data.submitted_full} lượt cả đề, ${data.submitted - data.submitted_full} lượt theo Part`,
    },
    { label: 'Tiến bộ', icon: TrendingUp, ...progressTile(data.trend) },
  ]

  return (
    <ul className="grid grid-cols-2 gap-4 xl:grid-cols-4">
      {tiles.map(({ label, icon: Icon, value, note }) => (
        <li key={label} className="border-border bg-card min-w-0 rounded-xl border-[1.5px] p-4 sm:p-5">
          <span className="flex items-center gap-2">
            <span className="bg-primary-soft text-primary-soft-foreground flex size-9 shrink-0 items-center justify-center rounded-lg">
              <Icon aria-hidden className="size-5" />
            </span>
            <span className="min-w-0 grow text-sm font-medium">{label}</span>
          </span>
          <span className="mt-3 block text-3xl font-bold tabular-nums">{value}</span>
          <span className="text-muted-foreground block text-xs leading-5">{note}</span>
        </li>
      ))}
    </ul>
  )
}
