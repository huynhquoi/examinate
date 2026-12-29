import { PageHeader } from '@/components/page-header'
import { ErrorNote } from '@/features/teacher/components/error-note'
import { OverviewCounts } from '@/features/teacher/overview/overview-counts'
import { OverviewRecent } from '@/features/teacher/overview/overview-recent'
import { OverviewTodo } from '@/features/teacher/overview/overview-todo'
import { useAdminOverview } from '@/features/teacher/overview/use-admin-overview'

export function AdminOverviewPage() {
  const overview = useAdminOverview()
  return (
    <div className="w-full space-y-6">
      <PageHeader title="Tổng quan" />
      <ErrorNote error={overview.error} fallback="Không tải được số liệu. Tải lại trang." />
      {overview.isPending && <p className="text-muted-foreground text-sm">Đang tải…</p>}
      {overview.data && (
        <>
          <OverviewCounts counts={overview.data.counts} />
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
            <OverviewTodo todo={overview.data.todo} />
            <OverviewRecent recent={overview.data.recent} />
          </div>
        </>
      )}
    </div>
  )
}
