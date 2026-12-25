import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useBreadcrumbLabel } from '@/components/app-shell/breadcrumb-label-context'
import { PageHeader } from '@/components/page-header'
import { TabBar } from '@/components/tab-bar'
import { StudentDictationTab } from '@/features/teacher/components/student-dictation-tab'
import { StudentPracticeTab } from '@/features/teacher/components/student-practice-tab'
import { useStudent } from '@/features/teacher/use-students'
import { useManageBase } from '@/features/teacher/staff-role'

const TABS = ['practice', 'dictation'] as const
type Tab = (typeof TABS)[number]

const TAB_LABELS = ['Luyện tập', 'Nghe điền từ']

export function TeacherStudentDetail() {
  const base = useManageBase()
  const { studentId } = useParams<{ studentId: string }>()
  const [tab, setTab] = useState<Tab>('practice')

  const student = useStudent(studentId).data
  useBreadcrumbLabel(student?.full_name)

  return (
    <div className="w-full space-y-4">
      <PageHeader
        title={student?.full_name ?? 'Học viên'}
        meta={
          student && (
            <>
              {student.student_code ?? '—'} ·{' '}
              {student.class ? (
                <Link to={`${base}/classes/${student.class.id}`} className="hover:underline">
                  {student.class.name}
                </Link>
              ) : (
                'Chưa xếp lớp'
              )}
            </>
          )
        }
      />

      <TabBar
        label="Hoạt động của học viên"
        tabs={TAB_LABELS}
        active={TABS.indexOf(tab)}
        onChange={(i) => setTab(TABS[i])}
      />

      {studentId && tab === 'practice' && <StudentPracticeTab studentId={studentId} />}
      {studentId && tab === 'dictation' && <StudentDictationTab studentId={studentId} />}
    </div>
  )
}
