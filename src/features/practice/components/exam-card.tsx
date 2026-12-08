import type { ReactNode } from 'react'
import { FileText } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { READING_PARTS } from '@/lib/toeic-constants'
import { cn } from '@/lib/utils'
import { describeExamProgress, type ExamProgress } from '../exam-progress'
import type { PracticeExamCard as PracticeExamCardData } from '../practice-types'

const READING = new Set<number>(READING_PARTS)

const TONE_CLASS = {
  done: 'bg-success-soft text-success-soft-foreground',
  doing: 'bg-accent-pink-soft text-accent-pink-soft-foreground',
  none: 'text-muted-foreground',
} as const

type Props = {
  exam: PracticeExamCardData
  progress?: ExamProgress
  showProgress?: boolean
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

export function ExamCard({ exam, progress, showProgress, onOpen }: Props) {
  const hasReading = exam.parts.some((p) => READING.has(p))
  const status = describeExamProgress(progress)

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

        {showProgress && (
          <span className={cn('rounded-md px-2.5 py-0.5 text-xs font-medium', TONE_CLASS[status.tone])}>
            {status.text}
          </span>
        )}
      </Card>
    </button>
  )
}
