/**
 * `/history/:attemptId` — chi tiết một lượt luyện tập đã nộp. Route THẬT, tự fetch
 * lại từ `attemptId` trong URL — F5 không mất gì (không state ẩn nào cần khôi phục).
 *
 * 403 (lượt của em khác, HOẶC token chết — server không phân biệt được, xem
 * `practice-history-api.ts`) → thông báo từ chối TẠI CHỖ, KHÔNG xoá token, KHÔNG đá
 * về form nhập tên (CLAUDE.md §2 NEVER #8 vẫn áp dụng y nguyên).
 *
 * Nút về đọc `location.state?.fromExamId`: có (vào từ tab "Lịch sử" của một đề cụ
 * thể) → quay lại đúng đề đó; không có (vào từ `/history` toàn cục, hoặc gõ thẳng
 * URL) → quay lại `/history` (phase-04.md, "Điều hướng vào/ra chi tiết lượt").
 */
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
  // Payload luyện tập KHÔNG có examTitle (`PracticeResult`, xem `practice-types.ts`)
  // — nhãn động luôn là "Chi tiết lượt" một khi đã tải xong (phase-03.md, bảng
  // Breadcrumb: "{examTitle nếu payload có, else 'Chi tiết lượt'}").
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
