import { useState } from 'react'
import { Inbox } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { NumericPagination } from '@/components/numeric-pagination'
import { canStartFullTest } from '../exam-capabilities'
import { summarizeExamProgress } from '../exam-progress'
import type { PracticeExamCard, PracticeTag } from '../practice-types'
import { usePracticeHistoryList } from '../use-practice-history'
import { ExamCard, ExamCardGrid } from './exam-card'
import { ExamSearchInput } from './exam-search-input'
import { FullTestConfirmDialog } from './full-test-confirm-dialog'
import { RecentHistoryPanel } from './recent-history-panel'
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
  onStartFullTest: (examId: string) => void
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
  onStartFullTest,
}: Props) {
  const history = usePracticeHistoryList(null)
  const progress = history.status === 'ready' ? summarizeExamProgress(history.attempts) : null
  const [confirmExam, setConfirmExam] = useState<PracticeExamCard | null>(null)

  return (
    <div className="grid w-full gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="min-w-0 space-y-4">
        <h1 className="text-xl font-bold">Luyện tập thi</h1>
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
            <ExamCard
              key={exam.id}
              exam={exam}
              progress={progress?.get(exam.id)}
              showProgress={progress !== null}
              showFullTestMeta
              actions={
                <>
                  {canStartFullTest(exam) && (
                    <Button type="button" size="sm" onClick={() => setConfirmExam(exam)}>
                      Full test
                    </Button>
                  )}
                  <Button type="button" size="sm" variant="outline" onClick={() => onOpenExam(exam.id)}>
                    Luyện Part
                  </Button>
                </>
              }
            />
          ))}
        </ExamCardGrid>

        <NumericPagination page={page} pageSize={pageSize} total={total} onPageChange={onPageChange} />
      </div>

      <aside className="hidden lg:sticky lg:top-4 lg:block lg:self-start">
        <RecentHistoryPanel state={history} />
      </aside>

      <FullTestConfirmDialog
        exam={confirmExam}
        onCancel={() => setConfirmExam(null)}
        onStart={() => {
          if (confirmExam !== null) onStartFullTest(confirmExam.id)
        }}
      />
    </div>
  )
}
