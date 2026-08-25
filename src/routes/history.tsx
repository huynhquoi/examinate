/**
 * `/history` — lịch sử MỌI lượt luyện tập của em đang định danh, mọi đề, mới nhất
 * trên đầu. Route THẬT (bookmark được, back/forward đúng nghĩa) — khác `doing`/
 * `review` của `/practice`, vốn cố tình không có URL riêng (phase-04.md, Key
 * Insights: lịch sử là dữ liệu ĐÃ NỘP, đọc lại được bất cứ lúc nào).
 *
 * Route không auth thứ SÁU của app (CLAUDE.md §2 NEVER #8) — nằm TRONG layout route
 * `RequireIdentity` ở `app.tsx`, dùng CHUNG gate với `/practice`/`/dictation`, không
 * thêm bề mặt gác mới.
 */
import { Loader2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { PracticeHistoryTable } from '@/components/practice-history-table'
import { usePracticeHistoryList } from '@/features/practice/use-practice-history'

export function PracticeHistoryPage() {
  const navigate = useNavigate()
  const state = usePracticeHistoryList(null)

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4 sm:p-6">
      <h1 className="text-lg font-semibold">Lịch sử luyện tập</h1>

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
