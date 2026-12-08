import { ExamTagChips } from './exam-tag-chips'
import { useExamTags } from '../use-exam-tags'

type Props = {
  examId: string
}

export function ExamTagEditor({ examId }: Props) {
  const examTags = useExamTags(examId)
  return <ExamTagChips examId={examId} assigned={examTags.data ?? []} />
}
