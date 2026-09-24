/**
 * Một thẻ đề trong lưới hub — DÙNG CHUNG bởi `/practice` (`practice-hub-view.tsx`)
 * VÀ `/dictation` (`dictation-exam-picker.tsx`, phase 02 Key Insight #5): cả hai giờ
 * đọc CÙNG MỘT `practice-hub`, khác nhau ở `listeningOnly` truyền lên server, nên
 * hình dạng thẻ (tiêu đề, tag, chip part Nghe/Đọc, số câu) là một, không hai bản.
 *
 * Bỏ "Đã luyện N lượt" (bản cũ) — hub không còn trả `practiceCount` (chỉ trang đề
 * mới có, qua `ExamPracticeHistory`); Requirements phase 02 chỉ còn: tiêu đề, tag,
 * chip part, số câu.
 */
import { FileText } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { READING_PARTS } from '@/lib/toeic-constants'
import type { PracticeExamCard as PracticeExamCardData } from '../practice-types'

const READING = new Set<number>(READING_PARTS)

type Props = {
  exam: PracticeExamCardData
  onOpen: (examId: string) => void
}

export function ExamCard({ exam, onOpen }: Props) {
  const hasReading = exam.parts.some((p) => READING.has(p))

  return (
    <button type="button" onClick={() => onOpen(exam.id)} className="block w-full text-left">
      <Card className="hover:border-primary-soft-border hover:bg-accent aspect-square items-center justify-center gap-2 p-5 text-center transition-colors">
        <FileText className="text-muted-foreground size-6" />
        <span className="line-clamp-3 text-base font-semibold">{exam.title}</span>

        {exam.tags.length > 0 && (
          <div className="flex flex-wrap justify-center gap-1">
            {exam.tags.map((tag) => (
              <Badge key={tag.id} variant="muted">
                {tag.name}
              </Badge>
            ))}
          </div>
        )}

        <div className="flex flex-wrap justify-center gap-1">
          {exam.hasListening && <Badge variant="listening">Nghe</Badge>}
          {hasReading && <Badge variant="reading">Đọc</Badge>}
        </div>

        <span className="text-muted-foreground text-xs">{exam.questionCount} câu</span>
      </Card>
    </button>
  )
}
