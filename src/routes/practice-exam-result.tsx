/**
 * `/practice/:examId/result` (phase 01) — màn xem lại NGAY sau khi nộp một lượt luyện
 * tập. Đọc `location.state.result` (plan.md Trục chung #2: session KHÔNG đi qua
 * `location.state`, CHỈ kết quả ĐÃ NỘP mới vào đây) — thiếu/sai hình dạng/`examId`
 * lệch với URL hiện tại (F5, bookmark, gõ tay, Back rồi Forward) → không có gì để
 * hiện, về lại trang đề (phase-01 Requirements).
 *
 * KHÔNG có `useLeaveAttemptGuard` — `result` KHÔNG phải "trang làm bài" (Trục chung
 * #3 loại trừ rõ), nên `<Navigate>` thẳng an toàn và Back từ đây là điều hướng bình
 * thường, không modal.
 */
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { PracticeReview } from '@/features/practice/components/practice-review'
import { buildPracticeDoSearch } from '@/features/practice/practice-step-params'
import type { PracticeResult } from '@/features/practice/practice-types'

type ResultLocationState = {
  examId: string
  result: PracticeResult
}

function isResultLocationState(value: unknown): value is ResultLocationState {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Record<string, unknown>
  return typeof candidate.examId === 'string' && typeof candidate.result === 'object' && candidate.result !== null
}

export function PracticeExamResult() {
  const { examId = '' } = useParams()
  const navigate = useNavigate()
  const location = useLocation()

  if (!isResultLocationState(location.state) || location.state.examId !== examId) {
    return <Navigate to={`/practice/${examId}`} replace />
  }

  const { result } = location.state

  return (
    <PracticeReview
      result={result}
      onPracticeAgain={() => navigate(`/practice/${examId}/do${buildPracticeDoSearch(result.parts, null)}`)}
      onBackToHub={() => navigate('/practice')}
    />
  )
}
