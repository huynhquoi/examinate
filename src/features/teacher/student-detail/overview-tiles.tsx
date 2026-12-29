import { ClipboardCheck, Percent, TrendingUp, Trophy } from 'lucide-react'
import { MIN_ANSWERED, toPercent } from '../stats/stats-schema'
import { StatTiles, type StatTile } from './stat-tiles'
import type { StudentOverview } from './use-student-detail'

const NO_FULL_TEST = 'Chưa nộp lượt cả đề nào'

function progressTile(trend: StudentOverview['trend']): Pick<StatTile, 'value' | 'note'> {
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
  const tiles: StatTile[] = [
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

  return <StatTiles tiles={tiles} />
}
