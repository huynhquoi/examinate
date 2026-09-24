/**
 * `/teacher/students/:studentId` — trang tổng hợp hoạt động của MỘT học sinh: hai
 * tab Luyện tập / Dictation, mỗi tab phân trang 20/trang, mở chi tiết từng lượt
 * bằng CHÍNH trang kết quả học sinh thấy (phase 05).
 *
 * Thay hẳn `student-practice.tsx` cũ (route `/teacher/students/:studentId/practice`,
 * chỉ có Luyện tập, RPC không phân trang) — phase-05.md Key Insight 3.
 */
import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useBreadcrumbLabel } from '@/components/app-shell/breadcrumb-label-context'
import { PageHeader } from '@/components/page-header'
import { StudentDictationTab } from '@/features/teacher/components/student-dictation-tab'
import { StudentPracticeTab } from '@/features/teacher/components/student-practice-tab'
import { useStudents } from '@/features/teacher/use-students'
import { cn } from '@/lib/utils'

const TABS = ['practice', 'dictation'] as const
type Tab = (typeof TABS)[number]

const TAB_LABEL: Record<Tab, string> = { practice: 'Luyện tập', dictation: 'Dictation' }

const TAB_BASE = 'rounded-full border px-3 py-1.5 text-sm font-medium transition-colors'
const TAB_ACTIVE = 'border-primary-soft-border bg-primary-soft text-primary-soft-foreground'
const TAB_INACTIVE = 'border-border text-muted-foreground hover:bg-accent'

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
        back={{ label: 'Học sinh', to: '/teacher/students' }}
      />

      <div role="tablist" aria-label="Hoạt động của học sinh" className="flex gap-2">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cn(TAB_BASE, tab === t ? TAB_ACTIVE : TAB_INACTIVE)}
          >
            {TAB_LABEL[t]}
          </button>
        ))}
      </div>

      {studentId && tab === 'practice' && <StudentPracticeTab studentId={studentId} />}
      {studentId && tab === 'dictation' && <StudentDictationTab studentId={studentId} />}
    </div>
  )
}
