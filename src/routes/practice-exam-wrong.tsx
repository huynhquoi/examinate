import { Loader2 } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { StudyLoadErrorView } from '@/features/practice/components/study-load-error-view'
import { useExamModeDialog } from '@/features/practice/components/use-exam-mode-dialog'
import { WrongQuestionsView } from '@/features/practice/components/wrong-questions-view'
import { usePracticeExamOutlet } from '@/features/practice/practice-exam-outlet-context'
import { useWrongQuestions } from '@/features/practice/use-wrong-questions'

export function PracticeExamWrong() {
  const { examId = '' } = useParams()
  const navigate = useNavigate()
  const { exam, identityToken } = usePracticeExamOutlet()
  const { state, retry } = useWrongQuestions(identityToken, examId)
  const { openMode, modeDialog } = useExamModeDialog()

  if (state.status === 'loading') {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="text-muted-foreground size-6 animate-spin" />
      </div>
    )
  }
  if (state.status === 'error') {
    return <StudyLoadErrorView error={state.error} onRetry={retry} onBackToHub={() => navigate('/practice')} />
  }

  return (
    <>
      <WrongQuestionsView
        examId={examId}
        title={exam.title}
        data={state.data}
        onPracticeAgain={() => openMode(exam, 'study')}
      />
      {modeDialog}
    </>
  )
}
