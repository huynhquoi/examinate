import { useParams } from 'react-router-dom'
import { useBreadcrumbLabel } from '@/components/app-shell/breadcrumb-label-context'
import { PageHeader } from '@/components/page-header'
import { ClassProgressTable } from '@/features/teacher/components/class-progress-table'
import { ErrorNote } from '@/features/teacher/components/error-note'
import { StudentBulkImport } from '@/features/teacher/components/student-bulk-import'
import { useClasses, useClassProgress } from '@/features/teacher/use-classes'

export function TeacherClassDetail() {
  const { classId = '' } = useParams<{ classId: string }>()
  const progress = useClassProgress(classId)
  const name = useClasses().data?.find((c) => c.id === classId)?.name
  useBreadcrumbLabel(name)

  // A failed background refetch keeps the page: unmounting would drop a pasted list or an open password dialog.
  if (progress.isError && !progress.data) return <ErrorNote error={progress.error} fallback="Không tải được lớp." />

  return (
    <div className="w-full space-y-6">
      <PageHeader title={name ?? 'Lớp'} meta={progress.data && `${progress.data.length} học viên`} />
      {progress.isError && <ErrorNote error={progress.error} fallback="Không tải lại được lớp." />}
      {progress.isPending && <p className="text-muted-foreground text-sm">Đang tải…</p>}
      {progress.data?.length === 0 && (
        <p className="text-muted-foreground py-6 text-center text-sm">Lớp chưa có học viên. Thêm ở bên dưới.</p>
      )}
      {progress.data && progress.data.length > 0 && <ClassProgressTable classId={classId} rows={progress.data} />}
      {progress.data && <StudentBulkImport classId={classId} />}
    </div>
  )
}
