/**
 * Chi tiết MỘT lượt luyện tập đã nộp — dùng `PracticeResultView` chung (phase 03),
 * giống hệt `PracticeReview` ở phần nội dung nhưng KHÁC ở nút về: `/history/:attemptId`
 * không nằm dưới layout `/practice/:examId` (nơi có Outlet context + route con
 * `setup/do/result`) nên không gắn `onPracticeAgain`/`onBackToHub` theo cách đó — nút
 * đọc `location.state?.fromExamId` — có (vào từ tab "Lịch sử" theo-đề) → về đúng đề
 * đó; không có (vào từ `/history` toàn cục) → về `/history` (phase-04.md, "Điều hướng
 * vào/ra chi tiết lượt").
 */
import { useLocation, useNavigate } from 'react-router-dom'
import { PageHeader } from '@/components/page-header'
import { PracticeResultView } from '@/features/result/practice-result/practice-result-view'
import type { PracticeResult } from '../practice-types'

export function PracticeAttemptDetailView({ result }: { result: PracticeResult }) {
  const navigate = useNavigate()
  const location = useLocation()
  const fromExamId = (location.state as { fromExamId?: string } | null)?.fromExamId

  return (
    <div className="w-full space-y-4">
      <PageHeader
        title="Xem lại lượt luyện tập"
        back={{
          label: fromExamId ? 'Luyện tập' : 'Lịch sử',
          onClick: () => navigate(fromExamId ? `/practice/${fromExamId}` : '/history'),
        }}
      />

      <PracticeResultView result={result} />
    </div>
  )
}
