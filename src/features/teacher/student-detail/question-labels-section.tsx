import { useState } from 'react'
import { NumericPagination } from '@/components/numeric-pagination'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import { formatDateTime } from '../assignments/assignment-status'
import { DataTable, type DataColumn } from '../table/data-table'
import { QUESTION_LABELS } from './question-label'
import { LABELS_PAGE_SIZE, useStudentQuestionLabels, type LabelledQuestion } from './use-student-detail'

type Props = { studentId: string; exams: { examId: string; examTitle: string }[] }

const COLUMNS: readonly DataColumn<LabelledQuestion>[] = [
  { key: 'no', header: 'Câu', className: 'tabular-nums', render: (q) => q.question_no },
  { key: 'part', header: 'Part', className: 'tabular-nums', render: (q) => q.part },
  { key: 'exam', header: 'Đề', render: (q) => q.exam_title },
  {
    key: 'label',
    header: 'Nhãn',
    render: (q) => <Badge variant={QUESTION_LABELS[q.label].variant}>{QUESTION_LABELS[q.label].text}</Badge>,
  },
  { key: 'wrong', header: 'Số lần sai', className: 'tabular-nums', render: (q) => `${q.wrong}/${q.attempts}` },
  { key: 'last', header: 'Lần cuối', className: 'tabular-nums', render: (q) => formatDateTime(q.last_at) },
]

export function QuestionLabelsSection({ studentId, exams }: Props) {
  const [examId, setExamId] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const labels = useStudentQuestionLabels(studentId, examId, page)

  return (
    <section aria-labelledby="question-labels" className="space-y-3">
      <div>
        <h2 id="question-labels" className="text-lg font-semibold">
          Câu hay sai
        </h2>
        <p className="text-muted-foreground text-xs">Chỉ tính câu đã trả lời trong bài Thi thử đã nộp, không tính câu bỏ trống.</p>
      </div>
      <Label className="flex items-center gap-2 text-sm font-normal">
        <span className="text-muted-foreground shrink-0">Đề:</span>
        <select
          value={examId ?? ''}
          onChange={(e) => {
            setExamId(e.target.value || null)
            setPage(1)
          }}
          className="border-border h-9 min-w-0 rounded-lg border bg-transparent px-2 py-1 text-sm"
        >
          <option value="">Tất cả</option>
          {exams.map((e) => (
            <option key={e.examId} value={e.examId}>
              {e.examTitle}
            </option>
          ))}
        </select>
      </Label>
      <DataTable
        caption="Câu hay sai"
        columns={COLUMNS}
        rows={labels.data?.rows}
        rowKey={(q) => q.question_id}
        loading={labels.isPending}
        stale={labels.isPlaceholderData}
        error={labels.error}
        emptyText="Chưa có câu nào trả lời sai."
      />
      <NumericPagination
        page={page}
        pageSize={LABELS_PAGE_SIZE}
        total={labels.data?.total ?? 0}
        onPageChange={setPage}
      />
    </section>
  )
}
