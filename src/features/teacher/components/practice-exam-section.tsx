/**
 * Nội dung tab "Luyện tập" trong `results.tsx` — thẻ số tổng quan + bảng câu hay sai,
 * gộp MỌI học sinh đã luyện đề này. Phase 03.
 *
 * Tách khỏi `results.tsx` để trang đó không phình quá 200 dòng (dev-rules).
 */
import { Card, CardContent } from '@/components/ui/card'
import { PracticeWeakQuestionsChart } from './practice-weak-questions-chart'
import { PracticeWeakQuestionsTable } from './practice-weak-questions-table'
import { usePracticeExamSummary, usePracticeExamWeakQuestions } from '../use-practice-dashboard'

const errMsg = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback)

const fmtScore = (n: number | null) => (n === null ? '—' : String(Math.round(n)))
const fmtPercent = (n: number | null) => (n === null ? '—' : `${Math.round(n * 100)}%`)

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <Card className="py-4">
      <CardContent className="space-y-1 px-4">
        <p className="text-muted-foreground text-sm">{label}</p>
        <p className="text-lg font-semibold tabular-nums">{value}</p>
      </CardContent>
    </Card>
  )
}

export function PracticeExamSection({ examId }: { examId: string | null }) {
  const summary = usePracticeExamSummary(examId)
  const weak = usePracticeExamWeakQuestions(examId)

  if (summary.isPending) return <p className="text-muted-foreground text-sm">Đang tải…</p>
  if (summary.isError) {
    return (
      <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
        {errMsg(summary.error, 'Không tải được thống kê luyện tập.')}
      </p>
    )
  }

  const stats = summary.data
  if (!stats) return null

  if (stats.total_attempts === 0) {
    return <p className="text-muted-foreground text-sm">Chưa có lượt luyện tập nào cho đề này.</p>
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <StatCard label="Tổng lượt" value={String(stats.total_attempts)} />
        <StatCard label="Đã nộp" value={String(stats.submitted_attempts)} />
        <StatCard label="Số học sinh" value={String(stats.distinct_students)} />
        <StatCard label="Điểm TB (full test)" value={fmtScore(stats.avg_total_score)} />
        <StatCard label="Tỉ lệ đúng TB" value={fmtPercent(stats.avg_raw_percent)} />
      </div>

      {weak.isPending && <p className="text-muted-foreground text-sm">Đang tải câu hay sai…</p>}
      {weak.isError && (
        <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
          {errMsg(weak.error, 'Không tải được thống kê câu hay sai.')}
        </p>
      )}
      {weak.data && (
        <>
          <PracticeWeakQuestionsChart stats={weak.data} />
          <PracticeWeakQuestionsTable stats={weak.data} emptyMessage="Chưa em nào sai câu nào." />
        </>
      )}
    </div>
  )
}
