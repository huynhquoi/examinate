/**
 * Lưới thẻ chọn đề — khuôn `PracticeHubView`, BỎ "Đã luyện N lượt" (con số đó
 * thuộc chế độ luyện tập part/full, sai ngữ cảnh và gây hiểu nhầm ở đây). KHÔNG
 * tái dùng trực tiếp `PracticeHubView` — thêm prop ẩn số lượt vào component đó
 * là chạm luồng `/practice` (phase-03.md, Key Insights). Danh sách `exams` ở
 * đây đã được lọc `hasListening` ở `use-dictation-flow.ts`.
 */
import { Button } from '@/components/ui/button'
import type { DictationExamCard } from '../use-dictation-flow'

type Props = {
  exams: DictationExamCard[]
  onOpenExam: (examId: string) => void
  pending: boolean
}

export function DictationExamPicker({ exams, onOpenExam, pending }: Props) {
  return (
    <div className="space-y-3">
      <p className="text-muted-foreground text-sm">Chọn đề để luyện nghe điền từ.</p>

      {exams.length === 0 && (
        <p className="border-border bg-card text-muted-foreground rounded-xl border p-4 text-center text-sm">
          Chưa có đề nghe nào mở luyện tập.
        </p>
      )}

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {exams.map((exam) => (
          <Button
            key={exam.id}
            type="button"
            variant="outline"
            onClick={() => onOpenExam(exam.id)}
            disabled={pending}
            className="border-border bg-card hover:bg-accent hover:border-primary flex aspect-square flex-col items-center justify-center gap-2 rounded-xl border p-5 text-center transition-colors"
          >
            <span className="line-clamp-3 text-base font-semibold">{exam.title}</span>
          </Button>
        ))}
      </div>
    </div>
  )
}
