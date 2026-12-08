import { Loader2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { PracticeHistoryTable } from '@/components/practice-history-table'
import { usePracticeHistoryList } from '@/features/practice/use-practice-history'

export function PracticeHistoryPage() {
  const navigate = useNavigate()
  const state = usePracticeHistoryList(null)

  return (
    <div className="w-full space-y-4">
      <h1 className="text-xl font-bold">Lịch sử luyện tập</h1>

      {state.status === 'loading' && (
        <div className="flex justify-center p-6">
          <Loader2 className="text-muted-foreground size-6 animate-spin" />
        </div>
      )}

      {state.status === 'error' && (
        <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
          {state.message}
        </p>
      )}

      {state.status === 'ready' && (
        <PracticeHistoryTable
          attempts={state.attempts}
          onSelect={(attemptId) => navigate(`/history/${attemptId}`)}
        />
      )}
    </div>
  )
}
