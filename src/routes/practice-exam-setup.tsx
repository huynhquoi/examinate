import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { PartPicker } from '@/features/practice/components/part-picker'
import { usePracticeExamOutlet } from '@/features/practice/practice-exam-outlet-context'
import { buildPracticeDoSearch, parsePracticeStepParams } from '@/features/practice/practice-step-params'

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-[50vh] w-full items-center justify-center p-6">
      <div className="w-full max-w-md">{children}</div>
    </div>
  )
}

export function PracticeExamSetup() {
  const { examId = '' } = useParams()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { exam } = usePracticeExamOutlet()

  const parsed = parsePracticeStepParams(searchParams, exam.parts)
  if (!parsed.ok || parsed.value.parts === null) {
    return <Navigate to={`/practice/${examId}`} replace />
  }
  const { parts } = parsed.value

  return (
    <Centered>
      <PartPicker
        examTitle={exam.title}
        parts={parts}
        onStart={(selfTimerSeconds) =>
          navigate(`/practice/${examId}/do${buildPracticeDoSearch(parts, selfTimerSeconds)}`)
        }
        onCancel={() => navigate(`/practice/${examId}`)}
      />
    </Centered>
  )
}
