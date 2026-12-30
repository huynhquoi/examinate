import { Loader2 } from 'lucide-react'
import { useParams } from 'react-router-dom'
import { useBreadcrumbLabel, useBreadcrumbParent } from '@/components/app-shell/breadcrumb-label-context'
import { PageHeader } from '@/components/page-header'
import { PracticeResultView } from '@/features/result/practice-result/practice-result-view'
import { useTeacherPracticeAttemptDetail } from '@/features/teacher/use-teacher-attempt-detail'
import { useStudent } from '@/features/teacher/use-students'
import { useManageBase } from '@/features/teacher/staff-role'

export function TeacherPracticeAttemptPage() {
  const base = useManageBase()
  const { studentId, attemptId } = useParams<{ studentId: string; attemptId: string }>()
  const detail = useTeacherPracticeAttemptDetail(attemptId)
  const student = useStudent(studentId).data
  useBreadcrumbLabel(student?.full_name)
  useBreadcrumbParent(student?.class?.name, `${base}/classes/${student?.class?.id ?? ''}`)

  return (
    <div className="w-full space-y-4">
      <PageHeader
        title="Chi tiết lượt luyện tập"
        back={{ label: 'Học viên', to: `${base}/students/${studentId}?tab=practice` }}
      />

      {detail.isPending && (
        <div className="flex justify-center p-6">
          <Loader2 className="text-muted-foreground size-6 animate-spin" />
        </div>
      )}
      {detail.isError && (
        <p className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
          {detail.error instanceof Error ? detail.error.message : 'Không xem được lượt này.'}
        </p>
      )}
      {detail.data && <PracticeResultView result={detail.data} canSaveVocab={false} />}
    </div>
  )
}
