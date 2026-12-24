import { Inbox } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { NumericPagination } from '@/components/numeric-pagination'
import { EMPTY_ACTIVITY, summarizeExamActivity } from '../exam-activity'
import type { PracticeExamCard as PracticeExamCardData, PracticeTag } from '../practice-types'
import { usePracticeHistoryList } from '../use-practice-history'
import { ExamCardGrid } from './exam-card'
import { ExamSearchInput } from './exam-search-input'
import { PracticeExamCard } from './practice-exam-card'
import { RecentHistoryPanel } from './recent-history-panel'
import { TagFilterBar } from './tag-filter-bar'
import { useExamModeDialog } from './use-exam-mode-dialog'

type Props = {
  studentName: string
  tags: PracticeTag[]
  exams: PracticeExamCardData[]
  activeTagId: string | null
  onTagChange: (tagId: string | null) => void
  query: string
  onQueryChange: (query: string) => void
  page: number
  pageSize: number
  total: number
  onPageChange: (page: number) => void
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
}: Props) {
  const history = usePracticeHistoryList(null)
  const activities =
    history.status === 'ready' ? summarizeExamActivity(history.attempts, history.studySessions) : null
  const { openMode, modeDialog } = useExamModeDialog()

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
            <PracticeExamCard
              key={exam.id}
              exam={exam}
              activity={activities === null ? null : (activities.get(exam.id) ?? EMPTY_ACTIVITY)}
              showLinks
              onOpenMode={openMode}
            />
          ))}
        </ExamCardGrid>

        <NumericPagination page={page} pageSize={pageSize} total={total} onPageChange={onPageChange} />
      </div>

      <aside className="hidden lg:sticky lg:top-4 lg:block lg:self-start">
        <RecentHistoryPanel state={history} />
      </aside>

      {modeDialog}
    </div>
  )
}
