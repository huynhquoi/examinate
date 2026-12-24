import { Inbox } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { NumericPagination } from '@/components/numeric-pagination'
import { ExamCardGrid } from '@/features/practice/components/exam-card'
import { ExamCardShell } from '@/features/practice/components/exam-card-shell'
import { ExamSearchInput } from '@/features/practice/components/exam-search-input'
import { TagFilterBar } from '@/features/practice/components/tag-filter-bar'
import type { PracticeExamCard, PracticeTag } from '@/features/practice/practice-types'

type Props = {
  tags: PracticeTag[]
  exams: PracticeExamCard[]
  activeTagId: string | null
  onTagChange: (tagId: string | null) => void
  query: string
  onQueryChange: (query: string) => void
  page: number
  pageSize: number
  total: number
  onPageChange: (page: number) => void
  onOpenExam: (examId: string, examTitle: string) => void
}

export function DictationExamPicker({
  tags,
  exams,
  activeTagId,
  onTagChange,
  query,
  onQueryChange,
  page,
  pageSize,
  total,
  onPageChange,
  onOpenExam,
}: Props) {
  return (
    <div className="w-full space-y-4">
      <p className="text-muted-foreground text-sm">Chọn đề để luyện nghe điền từ.</p>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <TagFilterBar tags={tags} activeTagId={activeTagId} onChange={onTagChange} />
        <ExamSearchInput value={query} onChange={onQueryChange} />
      </div>

      {exams.length === 0 && (
        <Card className="items-center gap-2 p-6 text-center">
          <Inbox className="text-muted-foreground size-6" />
          <p className="text-muted-foreground text-sm">Không có đề nghe nào khớp bộ lọc.</p>
        </Card>
      )}

      <ExamCardGrid>
        {exams.map((exam) => (
          <ExamCardShell key={exam.id} exam={exam} linkTitle={false}>
            <Button type="button" size="sm" className="mt-auto w-full" onClick={() => onOpenExam(exam.id, exam.title)}>
              Nghe điền từ
            </Button>
          </ExamCardShell>
        ))}
      </ExamCardGrid>

      <NumericPagination page={page} pageSize={pageSize} total={total} onPageChange={onPageChange} />
    </div>
  )
}
