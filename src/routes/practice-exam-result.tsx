import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useSessionUserId } from '@/features/auth/use-session'
import { PracticeReview } from '@/features/practice/components/practice-review'
import { buildPracticeDoSearch } from '@/features/practice/practice-step-params'
import type { PracticeResult } from '@/features/practice/practice-types'

type ResultLocationState = {
  examId: string
  userId: string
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
  const userId = useSessionUserId()

  // Router state outlives a sign-out: the next person on this tab must not see it.
  if (!isResultLocationState(location.state) || location.state.examId !== examId || location.state.userId !== userId) {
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
