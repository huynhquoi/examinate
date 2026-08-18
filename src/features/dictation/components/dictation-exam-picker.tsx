/**
 * Lưới thẻ chọn đề — khuôn `PracticeHubView`, BỎ "Đã luyện N lượt" (con số đó
 * thuộc chế độ luyện tập part/full, sai ngữ cảnh và gây hiểu nhầm ở đây). KHÔNG
 * tái dùng trực tiếp `PracticeHubView` — thêm prop ẩn số lượt vào component đó
 * là chạm luồng `/practice` (phase-03.md, Key Insights). Danh sách `exams` ở
 * đây đã được lọc `hasListening` ở `use-dictation-flow.ts`.
 */
import { Headphones, Inbox } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import type { DictationExamCard } from '../use-dictation-flow'

type Props = {
  exams: DictationExamCard[]
  onOpenExam: (examId: string) => void
  pending: boolean
}

export function DictationExamPicker({ exams, onOpenExam, pending }: Props) {
  return (
    <div className="space-y-4">
      <p className="text-muted-foreground text-sm">Chọn đề để luyện nghe điền từ.</p>

      {exams.length === 0 && (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-2 text-center">
            <Inbox className="text-muted-foreground size-6" />
            <p className="text-muted-foreground text-sm">Chưa có đề nghe nào mở luyện tập.</p>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {exams.map((exam) => (
          <button
            key={exam.id}
            type="button"
            onClick={() => onOpenExam(exam.id)}
            disabled={pending}
            className="disabled:pointer-events-none disabled:opacity-50"
          >
            <Card className="hover:border-primary flex aspect-square flex-col items-center justify-center gap-2 p-4 text-center transition-colors">
              <Headphones className="text-primary-soft-foreground size-6" />
              <span className="line-clamp-3 text-base font-semibold">{exam.title}</span>
            </Card>
          </button>
        ))}
      </div>
    </div>
  )
}
