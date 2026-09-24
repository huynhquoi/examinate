/**
 * Lưới chọn đề của `/dictation` (phase 02, tag hub) — tái dùng NGUYÊN thanh tag +
 * ô tìm + `ExamCard` + phân trang của `/practice` (Key Insight #5: dùng CHUNG một
 * `practice-hub`, khác nhau ở `listeningOnly: true` truyền lên server). KHÔNG viết
 * lại lưới thẻ lần thứ hai.
 *
 * Presentational thuần — `routes/dictation.tsx` giữ `usePracticeHubPage` + state
 * tag/q/page (cùng kiến trúc `routes/practice.tsx`, không qua URL vì `/dictation`
 * chưa cần bookmark theo bộ lọc).
 */
import { Inbox } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { NumericPagination } from '@/components/numeric-pagination'
import { ExamCard } from '@/features/practice/components/exam-card'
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
    <div className="space-y-4">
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

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {exams.map((exam) => (
          <ExamCard key={exam.id} exam={exam} onOpen={() => onOpenExam(exam.id, exam.title)} />
        ))}
      </div>

      <NumericPagination page={page} pageSize={pageSize} total={total} onPageChange={onPageChange} />
    </div>
  )
}
