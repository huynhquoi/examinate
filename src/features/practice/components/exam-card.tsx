import type { ReactNode } from 'react'
import { FileText } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { FULL_TEST_SECONDS } from '@/lib/toeic-constants'
import { cn } from '@/lib/utils'
import { canStartFullTest, examHasReading } from '../exam-capabilities'
import { describeExamProgress, type ExamProgress } from '../exam-progress'
import type { PracticeExamCard as PracticeExamCardData } from '../practice-types'

const TONE_CLASS = {
  done: 'bg-success-soft text-success-soft-foreground',
  doing: 'bg-accent-pink-soft text-accent-pink-soft-foreground',
  none: 'text-muted-foreground',
} as const

type Props = {
  exam: PracticeExamCardData
  progress?: ExamProgress
  showProgress?: boolean
  showFullTestMeta?: boolean
  actions: ReactNode
}

export function ExamCardGrid({ children }: { children: ReactNode }) {
  return (
    <div className="@container w-full">
      <div className="grid grid-cols-1 gap-3 @2xl:grid-cols-2">{children}</div>
    </div>
  )
}

export function ExamCard({ exam, progress, showProgress, showFullTestMeta, actions }: Props) {
  const status = describeExamProgress(progress)
  const meta =
    showFullTestMeta && canStartFullTest(exam)
      ? `${exam.questionCount} câu · ${FULL_TEST_SECONDS / 60} phút`
      : `${exam.questionCount} câu`

  return (
    <Card className="hover:border-primary-soft-border flex-row items-center gap-4 p-4 transition-colors">
      <div className="bg-muted text-muted-foreground flex size-11 shrink-0 items-center justify-center rounded-lg">
        <FileText className="size-5" />
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <span className="line-clamp-2 text-base font-semibold wrap-break-word">{exam.title}</span>

        <div className="flex flex-wrap items-center gap-1">
          <span className="text-muted-foreground mr-1 text-xs">{meta}</span>
          {exam.tags.map((tag) => (
            <Badge key={tag.id} variant="muted">
              {tag.name}
            </Badge>
          ))}
          {exam.hasListening && <Badge variant="listening">Nghe</Badge>}
          {examHasReading(exam) && <Badge variant="reading">Đọc</Badge>}
        </div>

        {showProgress && (
          <span
            className={cn('w-fit rounded-md px-2.5 py-0.5 text-xs font-medium', TONE_CLASS[status.tone])}
          >
            {status.text}
          </span>
        )}

        <div className="flex flex-wrap gap-2 pt-1">{actions}</div>
      </div>
    </Card>
  )
}
