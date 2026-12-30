import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { ErrorNote } from '../components/error-note'
import { QUESTION_LABELS } from '../student-detail/question-label'
import { DataTable, type DataColumn } from '../table/data-table'
import { ACCURACY_LEVELS, accuracyLevel, MIN_LEVEL_ANSWERS } from './accuracy-level'
import { QuestionDetailSheet } from './question-detail-sheet'
import { SheetFrame } from './sheet-frame'
import { MODE_NOTES, toPercent } from './stats-schema'
import { useStudentPart, type ClassScope, type StudentPart, type StudentPartQuestion } from './use-class-analytics'

export type OpenedCell = { studentId: string; fullName: string; part: number }

type Props = { scope: ClassScope; cell: OpenedCell; onClose: () => void }

export function PartCellSheet({ scope, cell, onClose }: Props) {
  const { data, isPending, error } = useStudentPart(scope, cell.studentId, cell.part)
  const [opened, setOpened] = useState<StudentPartQuestion | null>(null)
  const columns: DataColumn<StudentPartQuestion>[] = [
    {
      key: 'question',
      header: 'Câu',
      render: (r) => (
        <button
          type="button"
          onClick={() => setOpened(r)}
          aria-label={`Xem câu ${r.question_no}, ${r.exam_title}`}
          className="text-primary focus-visible:ring-ring/50 -my-1.5 rounded-sm py-1.5 font-medium tabular-nums outline-none hover:underline focus-visible:ring-2 pointer-coarse:min-h-11"
        >
          Câu {r.question_no}
        </button>
      ),
    },
    { key: 'exam', header: 'Đề', className: 'min-w-32 whitespace-normal', render: (r) => r.exam_title },
    {
      key: 'count',
      header: 'Sai / lượt trả lời',
      className: 'text-right tabular-nums',
      render: (r) => `${r.wrong} / ${r.attempts}`,
    },
    {
      key: 'label',
      header: 'Nhận xét',
      render: (r) => <Badge variant={QUESTION_LABELS[r.label].variant}>{QUESTION_LABELS[r.label].text}</Badge>,
    },
  ]

  return (
    <SheetFrame title={`${cell.fullName}, Part ${cell.part}`} subtitle="Chỉ tính bài Thi thử đã nộp" onClose={onClose}>
      {isPending && <p className="text-muted-foreground text-sm">Đang tải…</p>}
      <ErrorNote error={error} fallback="Không tải được chi tiết." />
      {data && (
        <>
          {scope.mode && <p className="text-muted-foreground text-sm">{MODE_NOTES[scope.mode]}</p>}
          <PartSummary data={data} />
          <section className="space-y-2">
            <h3 className="text-sm font-semibold">Câu trả lời sai ({data.wrong_questions})</h3>
            <p className="text-muted-foreground text-sm">
              Số lượt và nhận xét tính trên mọi lượt trong khoảng thời gian đang chọn.
              {data.rows.length < data.wrong_questions && ` Đang hiện ${data.rows.length} câu đầu.`}
            </p>
            <DataTable
              caption="Câu trả lời sai"
              columns={columns}
              rows={data.rows}
              rowKey={(r) => r.question_id}
              loading={false}
              error={null}
              emptyText="Không có câu nào trả lời sai."
            />
          </section>
        </>
      )}
      {opened !== null && <QuestionDetailSheet scope={scope} question={opened} onClose={() => setOpened(null)} />}
    </SheetFrame>
  )
}

function PartSummary({ data }: { data: StudentPart }) {
  const percent = toPercent(data.correct, data.answered)
  const verdict =
    data.answered < MIN_LEVEL_ANSWERS
      ? `Mới trả lời ${data.answered} câu, chưa đủ để xếp mức`
      : ACCURACY_LEVELS[accuracyLevel(percent)].label
  const facts = [
    { label: 'Lượt làm', value: data.attempts },
    { label: 'Đúng', value: data.correct },
    { label: 'Sai', value: data.wrong },
    { label: 'Bỏ trống', value: data.skipped },
  ]
  return (
    <>
      {data.answered > 0 && (
        <p className="text-sm">
          Đúng <strong className="tabular-nums">{percent}%</strong> số câu đã trả lời. {verdict}.
        </p>
      )}
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {facts.map((f) => (
          <div key={f.label} className="border-border rounded-lg border p-3">
            <dt className="text-muted-foreground text-sm">{f.label}</dt>
            <dd className="text-lg font-semibold tabular-nums">{f.value.toLocaleString('vi-VN')}</dd>
          </div>
        ))}
      </dl>
    </>
  )
}
