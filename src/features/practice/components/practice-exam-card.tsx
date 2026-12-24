import { CheckCircle2 } from 'lucide-react'
import { describeCardAction } from '../exam-card-progress'
import { EMPTY_ACTIVITY, type ExamActivity, type ExamStatus } from '../exam-activity'
import type { PracticeExamCard as PracticeExamCardData } from '../practice-types'
import { ExamActivityPanel } from './exam-activity-panel'
import { ExamCardLinks } from './exam-card-links'
import { ExamCardShell } from './exam-card-shell'
import type { ModeTab } from './exam-mode-dialog'
import { ExamModeButtons } from './exam-mode-buttons'

const PILL: Record<ExamStatus, { text: string; className: string }> = {
  none: { text: 'Chưa làm', className: 'border-border bg-card text-muted-foreground' },
  doing: {
    text: 'Đang làm',
    className: 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200',
  },
  done: { text: 'Đã hoàn thành', className: 'border-success-soft-border bg-success-soft text-success-soft-foreground' },
}

type Props = {
  exam: PracticeExamCardData
  // null while history is loading (or failed): no pill, placeholder panel.
  activity: ExamActivity | null
  showLinks?: boolean
  noteCount?: number
  onOpenMode: (exam: PracticeExamCardData, tab: ModeTab) => void
}

function StatusPill({ status }: { status: ExamStatus }) {
  const pill = PILL[status]
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${pill.className}`}
    >
      {status === 'done' && <CheckCircle2 aria-hidden className="size-3.5" />}
      {pill.text}
    </span>
  )
}

export function PracticeExamCard({ exam, activity, showLinks = false, noteCount, onOpenMode }: Props) {
  const shown = activity ?? EMPTY_ACTIVITY

  return (
    <ExamCardShell exam={exam} pill={activity === null ? null : <StatusPill status={shown.status} />}>
      <ExamActivityPanel examId={exam.id} activity={activity} />
      {showLinks && activity !== null && (
        <ExamCardLinks examId={exam.id} historyCount={shown.historyCount} noteCount={noteCount} />
      )}
      <ExamModeButtons
        examId={exam.id}
        action={describeCardAction(exam.id, shown)}
        onOpenMode={(tab) => onOpenMode(exam, tab)}
      />
    </ExamCardShell>
  )
}
