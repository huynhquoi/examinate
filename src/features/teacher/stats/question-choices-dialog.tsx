import { DialogFrame } from '@/components/dialog-frame'
import { ErrorNote } from '../components/error-note'
import { PercentBar } from './percent-bar'
import { toPercent } from './stats-schema'
import { useQuestionChoices, type QuestionChoices, type StatsScope, type WrongRow } from './use-practice-stats-filtered'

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

function ChoiceBars({ data }: { data: QuestionChoices }) {
  const total = data.answered + data.skipped
  const bars = [
    { label: 'A', count: data.chose_a },
    { label: 'B', count: data.chose_b },
    { label: 'C', count: data.chose_c },
    // Part 2 has three options, so the server sends null for D.
    ...(data.chose_d === null ? [] : [{ label: 'D', count: data.chose_d }]),
    { label: 'Bỏ qua', count: data.skipped },
  ]
  return (
    <>
      <dl className="space-y-2">
        {bars.map((bar) => (
          <div key={bar.label} className="grid grid-cols-[4rem_1fr_auto] items-center gap-3">
            <dt className="text-sm font-medium">{bar.label}</dt>
            <dd>
              <PercentBar percent={toPercent(bar.count, total)} />
            </dd>
            <dd className="text-muted-foreground text-sm tabular-nums">{bar.count} lượt</dd>
          </div>
        ))}
      </dl>
      <p className="text-muted-foreground mt-4 text-sm">
        {data.correct} trong {total} lượt chọn đúng.
      </p>
    </>
  )
}
