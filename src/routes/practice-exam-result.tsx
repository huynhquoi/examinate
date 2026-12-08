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
