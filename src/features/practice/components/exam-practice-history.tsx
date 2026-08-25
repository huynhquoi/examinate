/**
 * Nội dung tab "Lịch sử" trong `practice-exam-detail.tsx` — cùng bảng với
 * `/history`, lọc theo `examId` của đề đang xem. Số dòng đã nộp phải khớp
 * `exam.practiceCount` hiện ở đầu trang (cùng nguồn `practice_attempts`).
 *
 * Điều hướng vào chi tiết mang theo `state.fromExamId` — KHÁC `/history` toàn cục
 * (không mang state gì). Thiếu nó thì nút "← " ở trang chi tiết không biết quay về
 * đúng đề nào, luôn thoát ra `/history` (phase-04.md — fix từ red-team review).
 */
import { lazy, Suspense } from 'react'
import { Loader2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { PracticeHistoryTable } from '@/components/practice-history-table'
import { usePracticeHistoryList } from '../use-practice-history'

/** 1 điểm dữ liệu không phải xu hướng — ngưỡng tối thiểu để vẽ line chart (phase-07.md,
 * Requirements #3). Component cha (đây) quyết định render hay không, KHÔNG phải chart
 * tự ẩn bên trong (Implementation Steps #8). */
const MIN_ATTEMPTS_FOR_TREND = 2

/**
 * Lazy — CHỈ điểm nhập này (`recharts` + `chart.tsx`) mới cần tách chunk riêng
 * (phase-08.md). `/t/:token` (thi thật), `/practice`, `/dictation` không có lý do
 * tải kèm `recharts` (CLAUDE.md §6). Cùng pattern `TeacherApp` ở `src/app.tsx`.
 */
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
