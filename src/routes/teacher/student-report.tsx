import { Link, useLocation, useParams } from 'react-router-dom'
import { useBreadcrumbLabel, useBreadcrumbParent } from '@/components/app-shell/breadcrumb-label-context'
import { ErrorNote } from '@/features/teacher/components/error-note'
import { FinalReportView } from '@/features/teacher/reports/final-report-view'
import { ReportEditor } from '@/features/teacher/reports/report-editor'
import { reportFileName } from '@/features/teacher/reports/report-format'
import { usePrintReport } from '@/features/teacher/reports/use-print-report'
import { BAD_REPORT_LINK, useReport } from '@/features/teacher/reports/use-reports'
import { useManageBase } from '@/features/teacher/staff-role'
import { useStudentProfile } from '@/features/teacher/student-detail/use-student-detail'

export default function TeacherStudentReport() {
  const { studentId = '', reportId = '' } = useParams<{ studentId: string; reportId: string }>()
  const existingDraft = (useLocation().state as { existingDraft?: boolean } | null)?.existingDraft === true
  const base = useManageBase()
  const { data: profile, error: profileError } = useStudentProfile(studentId)
  const query = useReport(reportId)
  const report = query.data
  const data = report?.data ?? null
  const mismatch = report !== undefined && report.student_id !== studentId
  useBreadcrumbLabel(profile?.full_name)
  useBreadcrumbParent(profile?.class_name, `${base}/classes/${profile?.class_id ?? ''}`)
  const print = usePrintReport(report && data ? reportFileName(data.student.name, data.class.name, report.version) : null)

  // The draft form stays mounted when a reload fails, so nothing typed is lost.
  return (
    <div className="w-full space-y-4 print:block print:space-y-0">
      <h1 className="text-2xl font-bold break-words print:hidden">Báo cáo học tập{profile ? ` · ${profile.full_name}` : ''}</h1>
      <Link to={`${base}/students/${studentId}?tab=reports`} className="text-sm underline-offset-4 hover:underline print:hidden">
        Tất cả báo cáo của học viên
      </Link>
      <div className="print:hidden">
        <ErrorNote
          error={mismatch ? new Error(BAD_REPORT_LINK) : (query.error ?? profileError)}
          fallback="Không tải được báo cáo."
        />
      </div>
      {query.isPending && <p className="text-muted-foreground text-sm">Đang tải…</p>}
      {report && !mismatch && data === null && (
        <p className="text-sm">Lớp của bản nháp này đã bị xoá nên không còn số liệu. Xoá bản nháp ở tab Báo cáo của học viên.</p>
      )}
      {existingDraft && report?.status === 'draft' && (
        <p role="status" className="border-border bg-muted rounded-lg border p-3 text-sm print:hidden">
          Học viên đã có một bản nháp ở lớp này nên mở lại bản đó, kỳ báo cáo và nhận xét giữ như lần lưu trước.
        </p>
      )}
      {report && !mismatch && data !== null && report.status === 'draft' && (
        <ReportEditor
          key={report.id}
          report={report}
          data={data}
          onPrint={print}
          oldClass={profile != null && profile.class_id !== data.class.id}
          reload={async () => {
            const result = await query.refetch()
            // A failed refetch still carries the old data; returning it would wipe the typed text.
            return result.isError ? undefined : result.data
          }}
        />
      )}
      {report && !mismatch && data !== null && report.status === 'final' && (
        <FinalReportView
          report={report}
          data={data}
          currentClassId={profile?.class_id ?? null}
          base={`${base}/students/${studentId}/reports`}
          onPrint={print}
        />
      )}
    </div>
  )
}
