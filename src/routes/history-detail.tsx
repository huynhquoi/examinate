import { Loader2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useBreadcrumbLabel } from '@/components/app-shell/breadcrumb-label-context'
import { PracticeAttemptDetailView } from '@/features/practice/components/practice-attempt-detail-view'
import { usePracticeAttemptDetail } from '@/features/practice/use-practice-history'

function Centered({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-[50vh] w-full items-center justify-center p-6">
      <div className="w-full max-w-md space-y-3 text-center">{children}</div>
    </div>
  )
}

export function PracticeHistoryDetailPage() {
  const { attemptId } = useParams<{ attemptId: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const fromExamId = (location.state as { fromExamId?: string } | null)?.fromExamId
  const state = usePracticeAttemptDetail(attemptId)
  useBreadcrumbLabel(state.status === 'ready' ? 'Chi tiết lượt' : undefined)

  if (state.status === 'loading') {
    return (
      <Centered>
        <Loader2 className="text-muted-foreground mx-auto size-6 animate-spin" />
      </Centered>
    )
  }

  if (state.status === 'error') {
    return (
      <Centered>
        <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
          {state.message}
        </p>
        <button
          type="button"
          onClick={() => navigate(fromExamId ? `/practice/${fromExamId}` : '/history')}
          className="text-muted-foreground text-sm hover:underline"
        >
          {fromExamId ? '← Luyện tập' : '← Lịch sử'}
        </button>
      </Centered>
    )
  }

  return <PracticeAttemptDetailView result={state.result} />
}
