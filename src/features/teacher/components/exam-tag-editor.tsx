/**
 * Khối "Tag" ở trang sửa đề (phase 02) — tự tải tag đang gán của MỘT đề rồi giao
 * phần hiển thị/gán/bỏ cho `ExamTagChips` (dùng chung với bảng `/teacher/exams`).
 */
import { ExamTagChips } from './exam-tag-chips'
import { useExamTags } from '../use-exam-tags'

type Props = {
  examId: string
}

export function ExamTagEditor({ examId }: Props) {
  const examTags = useExamTags(examId)
  return <ExamTagChips examId={examId} assigned={examTags.data ?? []} />
}
