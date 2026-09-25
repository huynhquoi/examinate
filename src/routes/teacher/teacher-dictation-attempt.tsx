/**
 * `/teacher/students/:studentId/dictation/:attemptId` — chi tiết một lượt luyện
 * nghe điền từ của học sinh, cho GV. Cùng nguyên tắc `teacher-practice-attempt.tsx`:
 * `DictationResultView` mà học sinh thấy, payload tới từ `teacher-attempt-detail`.
 */
import { Loader2 } from 'lucide-react'
import { useParams } from 'react-router-dom'
import { useBreadcrumbLabel } from '@/components/app-shell/breadcrumb-label-context'
import { PageHeader } from '@/components/page-header'
import { mediaUrl } from '@/features/exam/exam-api'
import { DictationResultView } from '@/features/dictation/components/dictation-result-view'
import { useTeacherDictationAttemptDetail } from '@/features/teacher/use-teacher-attempt-detail'
import { useStudents } from '@/features/teacher/use-students'

export function TeacherDictationAttemptPage() {
  const { studentId, attemptId } = useParams<{ studentId: string; attemptId: string }>()
  const detail = useTeacherDictationAttemptDetail(attemptId)
  // Crumb giữa (`{ kind: 'dynamic' }` ở `teacher-breadcrumbs.ts`) là TÊN học sinh —
  // cùng nguồn `useStudents()` với `student-detail.tsx`, không thêm payload.
  const student = useStudents().data?.find((s) => s.id === studentId)
  useBreadcrumbLabel(student?.full_name)

  return (
    <div className="w-full space-y-4">
      <PageHeader
        title={detail.data?.examTitle ?? 'Chi tiết lượt luyện nghe'}
        back={{ label: 'Học sinh', to: `/teacher/students/${studentId}` }}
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
          {detail.data.audioPath !== null && (
            <audio controls preload="metadata" src={mediaUrl(detail.data.audioPath)} className="w-full">
              Trình duyệt của bạn không hỗ trợ phát audio.
            </audio>
          )}
          <DictationResultView result={detail.data} />
        </>
      )}
    </div>
  )
}
