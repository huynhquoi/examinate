import { Loader2 } from 'lucide-react'
import { useParams } from 'react-router-dom'
import { useBreadcrumbLabel, useBreadcrumbParent } from '@/components/app-shell/breadcrumb-label-context'
import { PageHeader } from '@/components/page-header'
import { DictationMediaCard, DictationPlayer } from '@/features/dictation/components/dictation-player'
import { DictationResultView } from '@/features/dictation/components/dictation-result-view'
import { useTeacherDictationAttemptDetail } from '@/features/teacher/use-teacher-attempt-detail'
import { useStudent } from '@/features/teacher/use-students'
import { useManageBase } from '@/features/teacher/staff-role'

export function TeacherDictationAttemptPage() {
  const base = useManageBase()
  const { studentId, attemptId } = useParams<{ studentId: string; attemptId: string }>()
  const detail = useTeacherDictationAttemptDetail(attemptId)
  const student = useStudent(studentId).data
  useBreadcrumbLabel(student?.full_name)
  useBreadcrumbParent(student?.class?.name, `${base}/classes/${student?.class?.id ?? ''}`)

  return (
    <div className="w-full space-y-4">
      <PageHeader
        title={detail.data?.examTitle ?? 'Chi tiết lượt luyện nghe'}
        back={{ label: 'Học viên', to: `${base}/students/${studentId}?tab=dictation` }}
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
      {detail.data && (
        <>
          <DictationPlayer audioPath={detail.data.audioPath} />
          <DictationMediaCard imagePath={detail.data.imagePath ?? null}>
            <DictationResultView result={detail.data} />
          </DictationMediaCard>
        </>
      )}
    </div>
  )
}
