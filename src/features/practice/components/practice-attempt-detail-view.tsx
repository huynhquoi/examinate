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
        back={
          fromExamId ? { label: 'Về trang đề', onClick: () => navigate(`/practice/${fromExamId}`) } : undefined
        }
      />

      <PracticeResultView result={result} />
    </div>
  )
}
