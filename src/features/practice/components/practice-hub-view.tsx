import { Inbox } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { NumericPagination } from '@/components/numeric-pagination'
import type { PracticeExamCard, PracticeTag } from '../practice-types'
import { ExamCard, ExamCardGrid } from './exam-card'
import { ExamSearchInput } from './exam-search-input'
import { TagFilterBar } from './tag-filter-bar'

type Props = {
  studentName: string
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
  onOpenExam: (examId: string) => void
}

export function PracticeHubView({
  studentName,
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
      <p className="text-muted-foreground text-sm">
        Xin chào, <strong className="text-foreground">{studentName}</strong>. Chọn đề để luyện tập.
      </p>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <TagFilterBar tags={tags} activeTagId={activeTagId} onChange={onTagChange} />
        <ExamSearchInput value={query} onChange={onQueryChange} />
      </div>

      {exams.length === 0 && (
        <Card className="items-center gap-2 p-6 text-center">
          <Inbox className="text-muted-foreground size-6" />
          <p className="text-muted-foreground text-sm">
            Không có đề nào khớp bộ lọc. Thử đổi tag hoặc từ khoá tìm.
          </p>
        </Card>
      )}

      <ExamCardGrid>
        {exams.map((exam) => (
          <ExamCard key={exam.id} exam={exam} onOpen={onOpenExam} />
        ))}
      </ExamCardGrid>

      <NumericPagination page={page} pageSize={pageSize} total={total} onPageChange={onPageChange} />
    </div>
  )
}
