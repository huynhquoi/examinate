import { lazy, Suspense, useEffect, useRef } from 'react'
import { Loader2 } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { usePracticeHistoryList } from '../use-practice-history'
import { StudentActivityList } from './student-activity-list'

const MIN_ATTEMPTS_FOR_TREND = 2

const PracticeScoreTrendChart = lazy(() => import('./practice-score-trend-chart'))

export function ExamPracticeHistory({ examId }: { examId: string }) {
  const state = usePracticeHistoryList(examId)
  const { hash } = useLocation()
  const rootRef = useRef<HTMLDivElement>(null)
  const ready = state.status === 'ready'

  // The list renders after the page, so the browser's own hash scroll has nothing to land on yet.
  useEffect(() => {
    if (ready && hash === '#lich-su') rootRef.current?.scrollIntoView({ block: 'start' })
  }, [ready, hash])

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
    <div ref={rootRef} className="scroll-mt-4 space-y-4">
      {submittedCount >= MIN_ATTEMPTS_FOR_TREND && (
        <Suspense fallback={<p className="text-muted-foreground text-sm">Đang tải biểu đồ…</p>}>
          <PracticeScoreTrendChart attempts={state.attempts} />
        </Suspense>
      )}
      <StudentActivityList attempts={state.attempts} studySessions={state.studySessions} mode="all" fromExamId={examId} />
    </div>
  )
}
