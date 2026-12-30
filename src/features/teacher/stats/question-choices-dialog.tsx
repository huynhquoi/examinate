import { DialogFrame } from '@/components/dialog-frame'
import { ErrorNote } from '../components/error-note'
import { ChoiceBars } from './choice-bars'
import { useQuestionChoices, type StatsScope, type WrongRow } from './use-practice-stats-filtered'

type Props = { scope: StatsScope; row: WrongRow; onClose: () => void }

export function QuestionChoicesDialog({ scope, row, onClose }: Props) {
  const choices = useQuestionChoices(scope, row.exam_id, row.question_no)
  return (
    <DialogFrame open onOpenChange={(open) => !open && onClose()} title={`Câu ${row.question_no}, Part ${row.part}`}>
      <p className="text-muted-foreground -mt-3 mb-4 text-sm">{row.exam_title}</p>
      {choices.isPending && <p className="text-muted-foreground text-sm">Đang tải…</p>}
      <ErrorNote error={choices.error} fallback="Không tải được phân bố lựa chọn." />
      {choices.data === null && <p className="text-muted-foreground text-sm">Không còn lượt trả lời nào cho câu này.</p>}
      {choices.data && <ChoiceBars data={choices.data} />}
    </DialogFrame>
  )
}
