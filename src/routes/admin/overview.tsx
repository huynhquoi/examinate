import { ChartLine, ClipboardCheck, ListTodo, Target } from 'lucide-react'
import { useState } from 'react'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { totalOf } from '@/features/teacher/overview/activity-series'
import { OverviewActivity } from '@/features/teacher/overview/overview-activity'
import { OverviewCard, QueryBlock } from '@/features/teacher/overview/overview-card'
import { OverviewCounts } from '@/features/teacher/overview/overview-counts'
import { OverviewFilters } from '@/features/teacher/overview/overview-filters'
import { OverviewParts } from '@/features/teacher/overview/overview-parts'
import { OverviewQuickActions } from '@/features/teacher/overview/overview-quick-actions'
import { OverviewRecent } from '@/features/teacher/overview/overview-recent'
import { OVERVIEW_SCHEMA } from '@/features/teacher/overview/overview-schema'
import { OverviewTodo } from '@/features/teacher/overview/overview-todo'
import { useAdminOverview } from '@/features/teacher/overview/use-admin-overview'
import { useLearningActivity } from '@/features/teacher/overview/use-learning-activity'
import { useStatsOverview } from '@/features/teacher/stats/use-practice-stats-filtered'
import { useTableParams } from '@/features/teacher/table/use-table-params'

const RECENT_SHORT = 5
const RECENT_LIST_ID = 'overview-recent-list'

export function AdminOverviewPage() {
  const { state, update } = useTableParams(OVERVIEW_SCHEMA)
  const classId = state.filters.class
  const days = state.filters.days === '30' ? 30 : 7
  const overview = useAdminOverview()
  const activity = useLearningActivity(classId, days)
  const stats = useStatsOverview({ classId, days })
  const [showAll, setShowAll] = useState(false)
  const submitted = activity.data ? totalOf(activity.data.days, 'exam') : activity.error ? null : undefined

  return (
    <div className="w-full space-y-6">
      <PageHeader
        title="Tổng quan"
        meta="Theo dõi hoạt động đào tạo và học tập."
        actions={<OverviewFilters classId={classId} days={days} onChange={update} />}
      />
      <OverviewCounts
        overview={overview.data ?? (overview.error ? null : undefined)}
        submitted={submitted}
        submittedStale={activity.isPlaceholderData}
        classId={classId}
        days={days}
      />
      <OverviewQuickActions />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        <OverviewCard id="overview-activity" title="Hoạt động học tập" icon={ChartLine} className="xl:col-span-3">
          <QueryBlock query={activity} fallback="Không tải được hoạt động học tập.">
            {(data) => <OverviewActivity days={data.days} />}
          </QueryBlock>
        </OverviewCard>
        <OverviewCard id="overview-todo" title="Cần xử lý" icon={ListTodo} className="xl:col-span-2">
          <QueryBlock query={overview} fallback="Không tải được việc cần xử lý.">
            {(data) => <OverviewTodo todo={data.todo} />}
          </QueryBlock>
        </OverviewCard>
        <OverviewCard id="overview-parts" title="Tỷ lệ đúng theo Part" icon={Target} className="xl:col-span-2">
          <QueryBlock query={stats} fallback="Không tải được tỷ lệ đúng.">
            {(data) => <OverviewParts parts={data.parts} />}
          </QueryBlock>
        </OverviewCard>
        <OverviewCard
          id="overview-recent"
          title="Bài nộp gần đây"
          icon={ClipboardCheck}
          className="xl:col-span-3"
          action={
            (activity.data?.recent.length ?? 0) > RECENT_SHORT && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-expanded={showAll}
                aria-controls={RECENT_LIST_ID}
                onClick={() => setShowAll(!showAll)}
              >
                {showAll ? 'Thu gọn' : 'Xem tất cả'}
              </Button>
            )
          }
        >
          <QueryBlock query={activity} fallback="Không tải được bài nộp gần đây.">
            {(data) => (
              <OverviewRecent
                recent={showAll ? data.recent : data.recent.slice(0, RECENT_SHORT)}
                listId={RECENT_LIST_ID}
              />
            )}
          </QueryBlock>
        </OverviewCard>
      </div>
    </div>
  )
}
