/**
 * `/teacher/students/:studentId/practice/:attemptId` — chi tiết một lượt luyện
 * tập của học sinh, cho GV. Dùng CHÍNH `PracticeResultView` mà học sinh thấy
 * (phase 03) — payload tới từ Edge Function `teacher-attempt-detail` (gate: sở
 * hữu HỌC SINH, CLAUDE.md §8 mục 3), không phải payload riêng cho GV.
 */
import { Loader2 } from 'lucide-react'
import { useParams } from 'react-router-dom'
import { useBreadcrumbLabel } from '@/components/app-shell/breadcrumb-label-context'
import { PageHeader } from '@/components/page-header'
import { PracticeResultView } from '@/features/result/practice-result/practice-result-view'
import { useTeacherPracticeAttemptDetail } from '@/features/teacher/use-teacher-attempt-detail'
import { useStudents } from '@/features/teacher/use-students'

export function TeacherPracticeAttemptPage() {
  const { studentId, attemptId } = useParams<{ studentId: string; attemptId: string }>()
  const detail = useTeacherPracticeAttemptDetail(attemptId)
  // Crumb giữa (`{ kind: 'dynamic' }` ở `teacher-breadcrumbs.ts`) là TÊN học sinh —
  // cùng nguồn `useStudents()` với `student-detail.tsx`, không thêm payload.
  const student = useStudents().data?.find((s) => s.id === studentId)
  useBreadcrumbLabel(student?.full_name)

  return (
    <div className="w-full space-y-4">
      <PageHeader
        title="Chi tiết lượt luyện tập"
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
      {detail.data && <PracticeResultView result={detail.data} />}
    </div>
  )
}
