import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useBreadcrumbLabel } from '@/components/app-shell/breadcrumb-label-context'
import { PageHeader } from '@/components/page-header'
import { TabBar } from '@/components/tab-bar'
import { StudentDictationTab } from '@/features/teacher/components/student-dictation-tab'
import { StudentPracticeTab } from '@/features/teacher/components/student-practice-tab'
import { useStudents } from '@/features/teacher/use-students'

const TABS = ['practice', 'dictation'] as const
type Tab = (typeof TABS)[number]

const TAB_LABELS = ['Luyện tập', 'Nghe điền từ']

export function TeacherStudentDetail() {
  const { studentId } = useParams<{ studentId: string }>()
  const students = useStudents()
  const [tab, setTab] = useState<Tab>('practice')

  const student = students.data?.find((s) => s.id === studentId)
  useBreadcrumbLabel(student?.full_name)

  return (
    <div className="w-full space-y-4">
      <PageHeader
        title={student?.full_name ?? 'Học sinh'}
        meta={
          student && (
            <>
              {student.student_code ?? '—'} · {student.class_label ?? '—'}
            </>
          )
        }
      />

      <TabBar
        label="Hoạt động của học sinh"
        tabs={TAB_LABELS}
        active={TABS.indexOf(tab)}
        onChange={(i) => setTab(TABS[i])}
      />

      {studentId && tab === 'practice' && <StudentPracticeTab studentId={studentId} />}
      {studentId && tab === 'dictation' && <StudentDictationTab studentId={studentId} />}
    </div>
  )
}
