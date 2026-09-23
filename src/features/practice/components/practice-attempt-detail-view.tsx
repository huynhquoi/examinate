/**
 * Chi tiết MỘT lượt luyện tập đã nộp — `ScoreLine` (export từ `practice-review.tsx`)
 * + `AnswerReview` NGUYÊN VẸN, giống `PracticeReview` ở phần nội dung nhưng KHÁC ở
 * nút về: `/history/:attemptId` không có máy trạng thái `usePracticeFlow` để gắn
 * `onPracticeAgain`/`onBackToHub`, nên nút đọc `location.state?.fromExamId` — có
 * (vào từ tab "Lịch sử" theo-đề) → về đúng đề đó; không có (vào từ `/history` toàn
 * cục) → về `/history` (phase-04.md, "Điều hướng vào/ra chi tiết lượt").
 */
import { useLocation, useNavigate } from 'react-router-dom'
import { AnswerReview } from '@/features/result/components/answer-review'
import type { PracticeResult } from '../practice-types'
import { ScoreLine } from './practice-review'
import { PageHeader } from '@/components/page-header'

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

      <ScoreLine result={result} />
      <AnswerReview groups={result.groups} questions={result.questions} />
    </div>
  )
}
