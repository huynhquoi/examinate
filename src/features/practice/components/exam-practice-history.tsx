import { lazy, Suspense } from 'react'
import { Loader2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { PracticeHistoryTable } from '@/components/practice-history-table'
import { usePracticeHistoryList } from '../use-practice-history'

const MIN_ATTEMPTS_FOR_TREND = 2

const PracticeScoreTrendChart = lazy(() => import('./practice-score-trend-chart'))

export function ExamPracticeHistory({ examId }: { examId: string }) {
  const navigate = useNavigate()
  const state = usePracticeHistoryList(examId)

  if (state.status === 'loading') {
    return (
      <div className="flex justify-center p-6">
        <Loader2 className="text-muted-foreground size-6 animate-spin" />
      </div>
    )
  }

  if (state.status === 'error') {
    return (
      <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">{state.message}</p>
    )
  }

  const submittedCount = state.attempts.filter((a) => a.submitted_at !== null).length

  return (
    <div className="space-y-4">
      {submittedCount >= MIN_ATTEMPTS_FOR_TREND && (
        <Suspense fallback={<p className="text-muted-foreground text-sm">Đang tải biểu đồ…</p>}>
          <PracticeScoreTrendChart attempts={state.attempts} />
        </Suspense>
      )}
      <PracticeHistoryTable
        attempts={state.attempts}
        onSelect={(attemptId) => navigate(`/history/${attemptId}`, { state: { fromExamId: examId } })}
      />
    </div>
  )
}
