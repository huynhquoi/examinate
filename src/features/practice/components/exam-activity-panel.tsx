import { Check, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ProgressRing } from '@/components/progress-ring'
import { cn } from '@/lib/utils'
import { describeCardProgress } from '../exam-card-progress'
import type { ExamActivity } from '../exam-activity'

type Props = { examId: string; activity: ExamActivity | null }

const BOX_CLASS = 'flex min-h-[4.5rem] items-center gap-3 rounded-2xl p-3'

export function ExamActivityPanel({ examId, activity }: Props) {
  // null = history not loaded yet; keep the slot so the card does not jump.
  if (activity === null) return <div aria-hidden className={cn(BOX_CLASS, 'bg-muted')} />

  const progress = describeCardProgress(activity)
  const tone = progress.done ? 'bg-success-soft' : activity.status === 'doing' ? 'bg-primary-soft/60' : 'bg-muted'

  return (
    <Link
      to={`/practice/${examId}`}
      className={cn(BOX_CLASS, tone, 'hover:brightness-[0.98] transition-[filter]')}
    >
      {progress.done ? (
        <span className="bg-success-soft-foreground flex size-14 shrink-0 items-center justify-center rounded-full text-white">
          <Check aria-label="Hoàn thành" className="size-7" strokeWidth={3} />
        </span>
      ) : (
        <ProgressRing
          fraction={progress.fraction}
          label={`${progress.ringText} đã làm`}
          size={56}
          trackClassName={activity.status === 'doing' ? 'stroke-primary-soft-border' : 'stroke-border'}
        >
          {progress.ringText}
        </ProgressRing>
      )}
      <div className="min-w-0 flex-1 space-y-2">
        <p className="text-sm font-semibold wrap-break-word">{progress.line}</p>
        <div aria-hidden className="bg-border/70 h-2 overflow-hidden rounded-full">
          <div
            className={cn('h-full rounded-full', progress.done ? 'bg-success-soft-foreground' : 'bg-primary-ink')}
            style={{ width: `${Math.round((progress.done ? 1 : progress.fraction) * 100)}%` }}
          />
        </div>
      </div>
      <ChevronRight aria-hidden className="text-muted-foreground size-5 shrink-0" />
    </Link>
  )
}
