import type { ReactNode } from 'react'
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

export function ExamCardGrid({ children }: { children: ReactNode }) {
  return (
    <div className="@container w-full">
      <div className="grid grid-cols-2 gap-4 @lg:grid-cols-3 @3xl:grid-cols-4 @5xl:grid-cols-5 @6xl:grid-cols-6">
        {children}
      </div>
    </div>
  )
}

export function ExamCard({ exam, onOpen }: Props) {
  const hasReading = exam.parts.some((p) => READING.has(p))

  return (
    <button type="button" onClick={() => onOpen(exam.id)} className="flex h-full w-full text-left">
      <Card className="hover:border-primary-soft-border hover:bg-accent aspect-square w-full items-center justify-center gap-2 p-4 text-center transition-colors">
        <FileText className="text-muted-foreground size-6 shrink-0" />
        <span className="line-clamp-3 shrink-0 text-base font-semibold wrap-break-word">{exam.title}</span>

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
