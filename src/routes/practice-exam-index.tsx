/**
 * `/practice/:examId` (index, phase 01) — màn chọn part/full test của một đề. Chỉ còn
 * render `PracticeExamDetail`; điều hướng sang bước kế tiếp là PUSH một URL tuyệt đối
 * (plan.md Trục chung #7: không `navigate('..')`) — không còn máy trạng thái
 * `detail → picking → doing → review` giữ tại chỗ như bản trước phase 01.
 */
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
