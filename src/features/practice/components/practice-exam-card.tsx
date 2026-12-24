import { Badge } from '@/components/ui/badge'
import { EMPTY_ACTIVITY, type ExamActivity, type ExamStatus } from '../exam-activity'
import type { PracticeExamCard as PracticeExamCardData } from '../practice-types'
import { ExamActivityPanel } from './exam-activity-panel'
import { ExamCardLinks } from './exam-card-links'
import { ExamCardShell } from './exam-card-shell'
import type { ModeTab } from './exam-mode-dialog'
import { ExamModeButtons } from './exam-mode-buttons'

const PILL: Record<ExamStatus, { text: string; variant: 'muted' | 'reading' | 'success' }> = {
  none: { text: 'Chưa làm', variant: 'muted' },
  doing: { text: 'Đang làm', variant: 'reading' },
  done: { text: 'Đã xong', variant: 'success' },
}

type Props = {
  exam: PracticeExamCardData
  // null while history is loading (or failed): no pill, placeholder panel.
  activity: ExamActivity | null
  showLinks?: boolean
  noteCount?: number
  onOpenMode: (exam: PracticeExamCardData, tab: ModeTab) => void
}

export function PracticeExamCard({ exam, activity, showLinks = false, noteCount, onOpenMode }: Props) {
  const shown = activity ?? EMPTY_ACTIVITY
  const pill = activity === null ? null : PILL[shown.status]

  return (
    <ExamCardShell
      exam={exam}
      pill={pill && <Badge variant={pill.variant}>{pill.text}</Badge>}
    >
      <ExamActivityPanel examId={exam.id} activity={activity} />
      {showLinks && activity !== null && (
        <ExamCardLinks examId={exam.id} historyCount={shown.historyCount} noteCount={noteCount} />
      )}
      <ExamModeButtons
        examId={exam.id}
        resumeParts={shown.resumeParts}
        onOpenMode={(tab) => onOpenMode(exam, tab)}
      />
    </ExamCardShell>
  )
}
