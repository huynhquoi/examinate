import { Inbox } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { NumericPagination } from '@/components/numeric-pagination'
import { ExamSearchInput } from '@/features/practice/components/exam-search-input'
import { TagFilterBar } from '@/features/practice/components/tag-filter-bar'
import type { PracticeExamCard, PracticeTag } from '@/features/practice/practice-types'
import { useDictationExamListProgress } from '../use-dictation-exam-list-progress'
import { DictationExamCard } from './dictation-exam-card'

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
  onOpen: (path: string) => void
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
  onOpen,
}: Props) {
  const progress = useDictationExamListProgress(exams.map((e) => e.id))

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <TagFilterBar tags={tags} activeTagId={activeTagId} onChange={onTagChange} />
        <ExamSearchInput value={query} onChange={onQueryChange} className="lg:shrink-0" />
      </div>

      {exams.length === 0 && (
        <Card className="items-center gap-2 p-6 text-center">
          <Inbox className="text-muted-foreground size-6" />
          <p className="text-muted-foreground text-sm">Không có đề nghe nào khớp bộ lọc.</p>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {exams.map((exam) => (
          <DictationExamCard
            key={exam.id}
            examId={exam.id}
            title={exam.title}
            progress={progress.status === 'ready' ? (progress.byExam.get(exam.id) ?? null) : null}
            loading={progress.status === 'loading'}
            onOpen={onOpen}
          />
        ))}
      </div>

      <NumericPagination page={page} pageSize={pageSize} total={total} onPageChange={onPageChange} />
    </div>
  )
}
