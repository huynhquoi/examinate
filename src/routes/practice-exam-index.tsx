import { PracticeExamDetail } from '@/features/practice/components/practice-exam-detail'
import { usePracticeExamOutlet } from '@/features/practice/practice-exam-outlet-context'

export function PracticeExamIndex() {
  const { exam, identityToken } = usePracticeExamOutlet()

  return <PracticeExamDetail key={exam.id} exam={exam} identityToken={identityToken} />
}
