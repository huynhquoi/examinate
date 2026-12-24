import { Play } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ProgressRing } from '@/components/progress-ring'
import { describeLatest, type ExamActivity } from '../exam-activity'

type Props = { examId: string; activity: ExamActivity | null }

const PANEL_CLASS = 'bg-muted flex min-h-[4.5rem] items-center gap-3 rounded-2xl p-3'

export function ExamActivityPanel({ examId, activity }: Props) {
  // null = history not loaded yet; keep the slot so the card does not jump.
  if (activity === null) return <div aria-hidden className={PANEL_CLASS} />

  const view = activity.latest === null ? null : describeLatest(activity.latest)

  return (
    <Link to={`/practice/${examId}`} className={`${PANEL_CLASS} hover:bg-accent transition-colors`}>
      {view === null ? (
        <ProgressRing fraction={null} label="Chưa làm">
          <Play aria-hidden className="text-muted-foreground size-4" />
        </ProgressRing>
      ) : (
        <ProgressRing fraction={view.fraction} label={`${view.ringLabel} ${view.ringCaption}`}>
          {view.ringLabel}
        </ProgressRing>
      )}
      <div className="min-w-0 text-sm">
        <p className="truncate font-semibold">{view === null ? 'Bạn chưa làm đề này' : view.line1}</p>
        <p className="text-muted-foreground truncate text-xs">
          {view === null ? 'Thi thử để biết điểm hiện tại' : view.line2}
        </p>
      </div>
    </Link>
  )
}
