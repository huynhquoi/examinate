import { useMemo } from 'react'
import { Inbox, Plus, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { EXAM_TABLE_COLUMNS, ExamRow } from '@/features/teacher/components/exam-row'
import { ExamListToolbar } from '@/features/teacher/components/exam-list-toolbar'
import { CLEAR_OF_BULK_BAR } from '@/features/teacher/table/bulk-bar-clearance'
import { cn } from '@/lib/utils'
import { ErrorNote } from '@/features/teacher/components/error-note'
import { ExamBulkActions } from '@/features/teacher/exams/exam-bulk-actions'
import { EXAMS_SCHEMA, filterExams, readTagIds } from '@/features/teacher/exams/exams-schema'
import { useExamReviewStatus, type ExamReviewStatus } from '@/features/teacher/exams/use-exam-review-status'
import { useRowSelection } from '@/features/teacher/table/use-row-selection'
import { useTableParams } from '@/features/teacher/table/use-table-params'
import type { Tag } from '@/features/teacher/use-exam-tags'
import { useExams } from '@/features/teacher/use-exams'

const NO_REVIEW: ReadonlyMap<string, ExamReviewStatus> = new Map()

export function AdminExams() {
  const exams = useExams()
  const review = useExamReviewStatus()
  const { state, update, search } = useTableParams(EXAMS_SCHEMA)

  const availableTags = useMemo(() => {
    const byId = new Map<string, Tag>()
    for (const exam of exams.data ?? []) for (const tag of exam.tags) byId.set(tag.id, tag)
    return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, 'vi'))
  }, [exams.data])

  // A tag that no exam carries any more must not hide the whole list.
  const activeTagIds = readTagIds(state.filters.tag).filter((id) => availableTags.some((t) => t.id === id))
  const reviewing = state.filters.review !== null
  const filtered = filterExams(exams.data ?? [], state, activeTagIds, review.data ?? NO_REVIEW)
  const selection = useRowSelection(filtered.map((e) => e.id), JSON.stringify(state))

  let emptyText = 'Không có đề nào khớp bộ lọc.'
  if (reviewing && review.isPending) emptyText = 'Đang kiểm tra các đề…'
  else if (reviewing && review.isError) emptyText = 'Chưa biết đề nào cần kiểm tra.'

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-xl font-bold">Đề thi</h1>
        <Button asChild size="sm">
          <Link to="/admin/exams/new">
            <Plus />
            Nhập đề
          </Link>
        </Button>
      </div>

      {exams.isPending && <p className="text-sm text-muted-foreground">Đang tải…</p>}
      {exams.isError && (
        <p className="flex items-center gap-1.5 rounded-lg bg-destructive/10 p-4 text-sm text-destructive">
          <TriangleAlert className="size-4" />
          Không tải được danh sách đề. Tải lại trang.
        </p>
      )}

      {exams.data && exams.data.length === 0 && (
        <Card>
          <CardContent className="space-y-2 text-center">
            <Inbox className="mx-auto size-6 text-muted-foreground" />
            <p className="text-sm font-medium">Chưa có đề nào</p>
            <p className="text-sm text-muted-foreground">
              Bấm <strong>Nhập đề</strong> ở trên: tải file mẫu, điền, rồi tải lên.
              <br />
              Hoặc bằng dòng lệnh:{' '}
              <code className="mt-1 inline-block">
                npm run import:exam -- de.xlsx --media &lt;dir&gt; --title "..."
              </code>
            </p>
          </CardContent>
        </Card>
      )}

      {exams.data && exams.data.length > 0 && (
        <div className="space-y-3">
          <ExamListToolbar
            state={state}
            onChange={update}
            onSearch={search}
            tags={availableTags}
            selectedTagIds={activeTagIds}
          />
          <ErrorNote error={review.error} fallback="Không tải được danh sách đề cần kiểm tra." />
          <div className={cn('overflow-hidden rounded-xl border-[1.5px] border-border', CLEAR_OF_BULK_BAR)}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-0">
                    <input
                      type="checkbox"
                      aria-label="Chọn tất cả đề trong danh sách"
                      checked={selection.allSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = selection.selected.size > 0 && !selection.allSelected
                      }}
                      onChange={selection.toggleAll}
                      disabled={filtered.length === 0}
                      className="accent-primary block size-4 pointer-coarse:size-5"
                    />
                  </TableHead>
                  <TableHead>Tên</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead>Ngày tạo</TableHead>
                  <TableHead>Tag</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((exam) => (
                  <ExamRow
                    key={exam.id}
                    exam={exam}
                    review={review.data?.get(exam.id)}
                    selected={selection.selected.has(exam.id)}
                    onToggle={() => selection.toggle(exam.id)}
                  />
                ))}
                {filtered.length === 0 && (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={EXAM_TABLE_COLUMNS} className="py-6 text-center text-muted-foreground">
                      {emptyText}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
          <ExamBulkActions exams={filtered.filter((e) => selection.selected.has(e.id))} onClear={selection.clear} />
        </div>
      )}
    </div>
  )
}
