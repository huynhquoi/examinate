import { useParams, useSearchParams } from 'react-router-dom'
import { useBreadcrumbLabel, useBreadcrumbParent } from '@/components/app-shell/breadcrumb-label-context'
import { TabBar } from '@/components/tab-bar'
import { ErrorNote } from '@/features/teacher/components/error-note'
import { StudentDictationTab } from '@/features/teacher/components/student-dictation-tab'
import { StudentPracticeTab } from '@/features/teacher/components/student-practice-tab'
import { ReportsTab } from '@/features/teacher/reports/reports-tab'
import { AssignmentsTab } from '@/features/teacher/student-detail/assignments-tab'
import { OverviewTab } from '@/features/teacher/student-detail/overview-tab'
import { ProfileTab } from '@/features/teacher/student-detail/profile-tab'
import { activeTabIndex, STUDENT_TABS, type StudentTab } from '@/features/teacher/student-detail/student-detail-tabs'
import { StudentDetailHeader } from '@/features/teacher/student-detail/student-detail-header'
import { BAD_LINK, useStudentProfile } from '@/features/teacher/student-detail/use-student-detail'
import { VocabTab } from '@/features/teacher/student-detail/vocab-tab'
import { useManageBase } from '@/features/teacher/staff-role'
import { NOT_YOURS } from '@/features/teacher/use-practice-stats'

export function TeacherStudentDetail() {
  const { studentId = '' } = useParams<{ studentId: string }>()
  const [params, setParams] = useSearchParams()
  const active = activeTabIndex(params.get('tab'))
  const tab: StudentTab = STUDENT_TABS[active].value

  const query = useStudentProfile(studentId)
  const profile = query.data
  useBreadcrumbLabel(profile?.full_name)
  useBreadcrumbParent(profile?.class_name, `${useManageBase()}/classes/${profile?.class_id ?? ''}`)

  // Only before a first load: a class move while open must not drop the profile tab's password.
  const denied = !profile && [NOT_YOURS, BAD_LINK].includes(query.error?.message ?? '')

  const openTab = (index: number) =>
    setParams((current) => {
      const next = new URLSearchParams(current)
      const { value } = STUDENT_TABS[index]
      if (value === null) next.delete('tab')
      else next.set('tab', value)
      next.delete('page')
      return next
    })

  // The profile tab is hidden, never unmounted: it can hold a password that is shown only once.
  return (
    <div className="w-full space-y-4">
      <StudentDetailHeader key={studentId} profile={profile} />
      <ErrorNote error={query.error} fallback="Không tải được thông tin học viên." />
      {profile === null && <p className="text-muted-foreground text-sm">Không tìm thấy học viên này.</p>}
      {profile !== null && !denied && (
        <>
          <TabBar
            label="Nội dung học viên"
            tabs={STUDENT_TABS.map((t) => t.label)}
            active={active}
            onChange={openTab}
          />
          {tab === null && <OverviewTab key={studentId} studentId={studentId} />}
          {tab === 'practice' && <StudentPracticeTab key={studentId} studentId={studentId} />}
          {tab === 'dictation' && <StudentDictationTab key={studentId} studentId={studentId} />}
          {tab === 'vocab' && <VocabTab key={studentId} studentId={studentId} />}
          {tab === 'assignments' && <AssignmentsTab studentId={studentId} noClass={profile?.class_id === null} />}
          {tab === 'reports' && profile && <ReportsTab key={studentId} profile={profile} />}
          {(tab === 'profile' || tab === 'reports') && query.isPending && <p className="text-muted-foreground text-sm">Đang tải…</p>}
          {profile && (
            <div hidden={tab !== 'profile'}>
              <ProfileTab key={studentId} profile={profile} />
            </div>
          )}
        </>
      )}
    </div>
  )
}
