import { useParams, useSearchParams } from 'react-router-dom'
import { useBreadcrumbLabel } from '@/components/app-shell/breadcrumb-label-context'
import { PageHeader } from '@/components/page-header'
import { TabBar } from '@/components/tab-bar'
import { AssignmentsPanel } from '@/features/teacher/assignments/assignments-panel'
import { ClassRosterTable } from '@/features/teacher/classes/class-roster-table'
import { ClassProgressTable } from '@/features/teacher/components/class-progress-table'
import { ErrorNote } from '@/features/teacher/components/error-note'
import { StudentBulkImport } from '@/features/teacher/components/student-bulk-import'
import { PracticeStatsPanel } from '@/features/teacher/stats/practice-stats-panel'
import { useClasses, useClassProgress } from '@/features/teacher/use-classes'

const TABS = [
  { value: null, label: 'Học viên' },
  { value: 'progress', label: 'Tiến độ' },
  { value: 'stats', label: 'Thống kê' },
  { value: 'assignments', label: 'Bài giao' },
] as const

export function TeacherClassDetail() {
  const { classId = '' } = useParams<{ classId: string }>()
  const [params, setParams] = useSearchParams()
  const active = Math.max(
    TABS.findIndex((t) => t.value === params.get('tab')),
    0,
  )
  const progress = useClassProgress(classId)
  const name = useClasses().data?.find((c) => c.id === classId)?.name
  useBreadcrumbLabel(name)

  const openTab = (index: number) =>
    setParams((current) => {
      const next = new URLSearchParams(current)
      const { value } = TABS[index]
      if (value === null) next.delete('tab')
      else next.set('tab', value)
      next.delete('page')
      return next
    })

  // A failed background refetch keeps the page: unmounting would drop a pasted list or an open password dialog.
  if (progress.isError && !progress.data) return <ErrorNote error={progress.error} fallback="Không tải được lớp." />

  // The student tab is hidden, never unmounted: it can hold passwords that are shown only once.
  return (
    <div className="w-full space-y-6">
      <PageHeader title={name ?? 'Lớp'} meta={progress.data && `${progress.data.length} học viên`} />
      <TabBar label="Nội dung lớp" tabs={TABS.map((t) => t.label)} active={active} onChange={openTab} />
      {progress.isError && <ErrorNote error={progress.error} fallback="Không tải lại được lớp." />}
      {progress.isPending && <p className="text-muted-foreground text-sm">Đang tải…</p>}
      {progress.data && (
        <>
          <div hidden={active !== 0} className="space-y-6">
            <ClassRosterTable classId={classId} rows={progress.data} />
            <StudentBulkImport classId={classId} />
          </div>
          {active === 1 && <ClassProgressTable rows={progress.data} />}
          {active === 2 && <PracticeStatsPanel classId={classId} />}
          {active === 3 && <AssignmentsPanel classId={classId} />}
        </>
      )}
    </div>
  )
}
