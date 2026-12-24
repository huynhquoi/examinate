import type { ReactNode } from 'react'
import { Clock, FileText } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card } from '@/components/ui/card'
import { FULL_TEST_SECONDS } from '@/lib/toeic-constants'
import { canStartFullTest } from '../exam-capabilities'
import type { PracticeExamCard } from '../practice-types'

type Props = {
  exam: PracticeExamCard
  pill?: ReactNode
  linkTitle?: boolean
  children: ReactNode
}

export function ExamCardShell({ exam, pill, linkTitle = true, children }: Props) {
  const titleClass = 'min-w-0 text-base leading-snug font-bold wrap-break-word'

  return (
    <Card className="hover:border-primary-soft-border h-full gap-3 rounded-2xl p-5 shadow-sm transition-colors">
      <div className="flex items-start justify-between gap-3">
        {linkTitle ? (
          <Link to={`/practice/${exam.id}`} className={`${titleClass} hover:underline`}>
            {exam.title}
          </Link>
        ) : (
          <span className={titleClass}>{exam.title}</span>
        )}
        {pill}
      </div>

      <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        <span className="inline-flex items-center gap-1.5">
          <FileText aria-hidden className="size-3.5" />
          {exam.questionCount} câu
        </span>
        {canStartFullTest(exam) && (
          <span className="inline-flex items-center gap-1.5">
            <Clock aria-hidden className="size-3.5" />
            {FULL_TEST_SECONDS / 60} phút
          </span>
        )}
      </div>

      {children}
    </Card>
  )
}
