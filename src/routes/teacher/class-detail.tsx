import { useEffect, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useBreadcrumbLabel } from '@/components/app-shell/breadcrumb-label-context'
import { PageHeader } from '@/components/page-header'
import { TabBar } from '@/components/tab-bar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { AssignmentFormDialog } from '@/features/teacher/assignments/assignment-form-dialog'
import { AssignmentsPanel } from '@/features/teacher/assignments/assignments-panel'
import { classDatesLabel } from '@/features/teacher/classes/class-dates'
import { ClassOverviewPanel } from '@/features/teacher/classes/class-overview-panel'
import { ClassSchedulePanel } from '@/features/teacher/schedule/class-schedule-panel'
import { ClassRosterPanel } from '@/features/teacher/classes/class-roster-panel'
import { ClassSettingsMenu } from '@/features/teacher/classes/class-settings-menu'
import { ClassProgressTable } from '@/features/teacher/components/class-progress-table'
import { ErrorNote } from '@/features/teacher/components/error-note'
import { useManageBase } from '@/features/teacher/staff-role'
import { PracticeStatsPanel } from '@/features/teacher/stats/practice-stats-panel'
import { ClassTuitionPanel } from '@/features/teacher/tuition/class-tuition-panel'
import { useClasses, useClassProgress } from '@/features/teacher/use-classes'

const TABS = [
  { value: null, label: 'Tổng quan' },
  { value: 'schedule', label: 'Lịch học' },
  { value: 'students', label: 'Học viên' },
  { value: 'progress', label: 'Tiến độ' },
  { value: 'stats', label: 'Phân tích học tập' },
  { value: 'assignments', label: 'Bài giao' },
  { value: 'tuition', label: 'Học phí' },
] as const

export function TeacherClassDetail() {
  const { classId = '' } = useParams<{ classId: string }>()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const base = useManageBase()
  const active = Math.max(
    TABS.findIndex((t) => t.value === params.get('tab')),
    0,
  )
  const tab = TABS[active].value
  const [assigning, setAssigning] = useState(false)
  const progress = useClassProgress(classId)
  const { refetch } = progress
  const shownTab = useRef(tab)
  const classes = useClasses()
  const row = classes.data?.find((c) => c.id === classId)
  const name = row?.name
  const ended = row != null && row.endedAt !== null
  const dates = row ? classDatesLabel(row.startsOn, row.endsOn) : null
  useBreadcrumbLabel(name)

  // The overview tab refetches when opened; refetch this too so the two tabs never disagree.
  useEffect(() => {
    if (shownTab.current === tab) return
    shownTab.current = tab
    void refetch()
  }, [tab, refetch])

  // Every tab reads its own search and filters from the URL, so none of them carry over.
  const openTab = (index: number) => {
    const { value } = TABS[index]
    setParams(value === null ? {} : { tab: value })
  }

  // A failed background refetch keeps the page: unmounting would drop a pasted list or an open password dialog.
  if (progress.isError && !progress.data) return <ErrorNote error={progress.error} fallback="Không tải được lớp." />

  // The student tab is hidden, never unmounted: it can hold passwords that are shown only once.
  return (
    <div className="w-full space-y-6">
      <PageHeader
        title={name ?? 'Lớp'}
        meta={
          progress.data && (
            <span className="flex flex-wrap items-center gap-2">
              {progress.data.length} học viên{dates !== null && ` · ${dates}`}
              {ended && <Badge variant="muted">Đã kết thúc</Badge>}
            </span>
          )
        }
        actions={
          row && (
            <>
              {!ended && (
                <Button onClick={() => setAssigning(true)}>
                  <Plus />
                  Giao bài
                </Button>
              )}
              <ClassSettingsMenu gear row={row} onDeleted={() => navigate(`${base}/classes`)} />
            </>
          )
        }
      />
      <TabBar label="Nội dung lớp" tabs={TABS.map((t) => t.label)} active={active} onChange={openTab} />
      <ErrorNote error={classes.error} fallback="Không tải được tên lớp và cài đặt lớp." />
      {progress.isError && <ErrorNote error={progress.error} fallback="Không tải lại được lớp." />}
      {progress.isPending && <p className="text-muted-foreground text-sm">Đang tải…</p>}
      {progress.data && (
        <>
          <div hidden={tab !== 'students'}>
            <ClassRosterPanel classId={classId} className={name ?? 'lop'} rows={progress.data} active={tab === 'students'} />
          </div>
          {tab === null && <ClassOverviewPanel classId={classId} />}
          {tab === 'schedule' && <ClassSchedulePanel classId={classId} ended={ended} />}
          {tab === 'progress' && <ClassProgressTable rows={progress.data} />}
          {tab === 'stats' && <PracticeStatsPanel classId={classId} />}
          {tab === 'assignments' && <AssignmentsPanel classId={classId} ended={ended} />}
          {tab === 'tuition' && <ClassTuitionPanel classId={classId} />}
        </>
      )}
      {assigning && <AssignmentFormDialog classId={classId} onClose={() => setAssigning(false)} />}
    </div>
  )
}
