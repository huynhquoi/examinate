import { useNavigate } from 'react-router-dom'
import { PracticeExamDetail } from '@/features/practice/components/practice-exam-detail'
import { usePracticeExamOutlet } from '@/features/practice/practice-exam-outlet-context'

export function PracticeExamIndex() {
  const { exam, identityToken } = usePracticeExamOutlet()
  const navigate = useNavigate()

  return (
    <PracticeExamDetail
      exam={exam}
      identityToken={identityToken}
      onPracticeParts={(parts) => navigate(`/practice/${exam.id}/setup?parts=${parts.join(',')}`)}
      onPracticeFullTest={() => navigate(`/practice/${exam.id}/do`)}
      onBack={() => navigate('/practice')}
    />
  )
}
