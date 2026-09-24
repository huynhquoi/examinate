/**
 * Thẻ tổng của trang kết quả: "Kết quả x/y" · "Độ chính xác p%" · "Thời gian
 * hh:mm:ss" (phase 03, Requirements). Full test thêm dòng điểm quy đổi L/R/tổng
 * nếu có (đề Reading-only vẫn không có điểm tổng — NEVER #9, một part lẻ hay đề
 * thiếu Nghe đều không có bảng quy đổi để cộng).
 */
import { formatCountdown } from '@/features/exam/timer-math'
import type { PracticeScore } from '@/features/practice/practice-types'
import type { PracticeResultSummary } from './summarize-practice-result'

type Props = {
  summary: PracticeResultSummary
  score: PracticeScore
  scope: 'full' | 'part'
  durationSeconds: number | null
}

export function ResultSummaryCard({ summary, score, scope, durationSeconds }: Props) {
  return (
    <div className="border-border bg-card space-y-3 rounded-xl border p-4 text-center">
      <p className="text-2xl font-semibold tabular-nums">
        {summary.correct}/{summary.total}
        <span className="text-muted-foreground ml-1.5 text-sm font-normal">câu đúng</span>
      </p>

      <div className="text-muted-foreground flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm">
        <span>
          Độ chính xác <strong className="text-foreground tabular-nums">{summary.accuracy}%</strong>
        </span>
        <span>
          Thời gian{' '}
          <strong className="text-foreground tabular-nums">
            {durationSeconds === null ? '—' : formatCountdown(durationSeconds)}
          </strong>
        </span>
      </div>

      {scope === 'full' && score.total !== null && (
        <p className="text-muted-foreground text-sm">
          Quy đổi: {score.scaledListening ?? '—'} (Nghe) + {score.scaledReading ?? '—'} (Đọc) ={' '}
          <strong className="text-foreground">{score.total}</strong>
        </p>
      )}
    </div>
  )
}
