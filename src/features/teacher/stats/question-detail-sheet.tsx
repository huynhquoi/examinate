import { ReviewGroupCard } from '@/features/result/components/review-group-card'
import { ErrorNote } from '../components/error-note'
import { ChoiceBars } from './choice-bars'
import { SheetFrame } from './sheet-frame'
import { MODE_NOTES } from './stats-schema'
import { useQuestionDetail, type ClassScope, type QuestionRef, type WrongStudent } from './use-class-analytics'

type Props = { scope: ClassScope; question: QuestionRef; onClose: () => void }

export function QuestionDetailSheet({ scope, question, onClose }: Props) {
  const { data, isPending, error } = useQuestionDetail(scope, question)
  return (
    <SheetFrame title={`Câu ${question.question_no}, Part ${question.part}`} subtitle={question.exam_title} onClose={onClose}>
      {isPending && <p className="text-muted-foreground text-sm">Đang tải…</p>}
      <ErrorNote error={error} fallback="Không tải được chi tiết câu." />
      {data && (
        <>
          <section>
            <h3 className="mb-2 text-sm font-semibold">Lựa chọn của lớp</h3>
            {scope.mode && <p className="text-muted-foreground mb-2 text-sm">{MODE_NOTES[scope.mode]}</p>}
            <ChoiceBars data={data.choices} perStudent={Boolean(scope.mode)} />
          </section>
          <WrongStudents rows={data.wrongStudents} oneEach={Boolean(scope.mode)} />
          <section className="space-y-2">
            <h3 className="text-sm font-semibold">Nội dung và đáp án</h3>
            <ReviewGroupCard group={data.group} items={data.questions} registerRef={() => {}} mode="answer-key" stacked />
          </section>
        </>
      )}
    </SheetFrame>
  )
}

function WrongStudents({ rows, oneEach }: { rows: WrongStudent[]; oneEach: boolean }) {
  return (
    <section>
      <h3 className="mb-2 text-sm font-semibold">Học viên trả lời sai ({rows.length})</h3>
      {rows.length === 0 ? (
        <p className="text-muted-foreground text-sm">Không có học viên nào trả lời sai câu này.</p>
      ) : (
        <ul className="divide-border divide-y">
          {rows.map((r) => (
            <li key={r.student_id} className="flex flex-wrap items-baseline justify-between gap-x-3 py-1.5 text-sm">
              <span className="font-medium">{r.full_name}</span>
              <span className="text-muted-foreground tabular-nums">
                Chọn {r.wrong_choices.join(', ')}
                {!oneEach && `, sai ${r.wrong} trong ${r.answered} lượt`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
