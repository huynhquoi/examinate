import { Loader2 } from 'lucide-react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { StudyLoadErrorView } from '@/features/practice/components/study-load-error-view'
import { StudySessionView } from '@/features/practice/components/study-session-view'
import { usePracticeExamOutlet } from '@/features/practice/practice-exam-outlet-context'
import { parsePracticeStepParams } from '@/features/practice/practice-step-params'
import { useStudySession } from '@/features/practice/use-study-session'

type Props = { identityToken: string; examId: string; parts: number[] }

function StudyScreen({ identityToken, examId, parts }: Props) {
  const navigate = useNavigate()
  const s = useStudySession(identityToken, examId, parts)

  if (s.load.status === 'error') {
    return <StudyLoadErrorView error={s.load.error} onRetry={s.reload} onBackToHub={() => navigate('/practice')} />
  }
  if (s.load.status === 'loading') {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="text-muted-foreground size-6 animate-spin" />
      </div>
    )
  }
  return <StudySessionView examId={examId} parts={parts} s={s} />
}

export function PracticeExamStudy() {
  const { examId = '' } = useParams()
  const [searchParams] = useSearchParams()
  const { exam, identityToken } = usePracticeExamOutlet()
  const parsed = parsePracticeStepParams(searchParams, exam.parts)

  // Study needs an explicit part list and has no timer.
  if (!parsed.ok || parsed.value.parts === null || parsed.value.timer !== null) {
    return <Navigate to={`/practice/${examId}`} replace />
  }
  return <StudyScreen identityToken={identityToken} examId={examId} parts={parsed.value.parts} />
}
