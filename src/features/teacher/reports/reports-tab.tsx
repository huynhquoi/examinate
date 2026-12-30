import { useState } from 'react'
import { FileText } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { formatDay } from '../classes/class-dates'
import { OverviewCard, QueryBlock } from '../overview/overview-card'
import { useManageBase } from '../staff-role'
import type { StudentProfile } from '../student-detail/use-student-detail'
import { ConfirmReportDialog } from './confirm-report-dialog'
import { CreateReportDialog } from './create-report-dialog'
import { formatVnDay } from './report-format'
import type { ReportListItem } from './report-types'
import { useDeleteDraft, useStudentReports } from './use-reports'

type RowProps = { report: ReportListItem; currentClassId: string | null; to: string; onDelete: () => void }

function ReportRow({ report, currentClassId, to, onDelete }: RowProps) {
  const draft = report.status === 'draft'
  // The class was deleted: there is nothing left to count for this draft.
  const orphan = draft && report.class_id === null
  const oldClass = draft && !orphan && report.class_id !== currentClassId
  return (
    <li className="border-border flex flex-wrap items-center gap-x-4 gap-y-2 border-t py-3 first:border-t-0">
      <div className="min-w-0 flex-1 basis-60 space-y-1">
        <p className="flex flex-wrap items-center gap-2 text-sm font-medium break-words">
          {report.class_name ?? 'Lớp đã xoá'}
          <Badge variant={draft ? 'muted' : 'success'}>{draft ? 'Bản nháp' : `Bản ${report.version}`}</Badge>
        </p>
        <p className="text-muted-foreground text-xs">
          Kỳ {formatDay(report.period_from)} – {formatDay(report.period_to)} ·{' '}
          {report.finalized_at === null ? `sửa ngày ${formatVnDay(report.updated_at)}` : `chốt ngày ${formatVnDay(report.finalized_at)}`}
        </p>
        {orphan && <p className="text-muted-foreground text-xs">Lớp đã bị xoá nên chỉ xoá được bản nháp này.</p>}
        {oldClass && <p className="text-muted-foreground text-xs">Học viên đã chuyển lớp nên bản nháp này chỉ còn xem hoặc xoá được.</p>}
      </div>
      <div className="flex gap-2">
        {!orphan && (
          <Link to={to} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            {!draft ? 'Xem và in' : oldClass ? 'Xem' : 'Viết tiếp'}
          </Link>
        )}
        {draft && (
          <Button type="button" variant="outline" size="sm" onClick={onDelete}>
            Xoá nháp
          </Button>
        )}
      </div>
    </li>
  )
}

export function ReportsTab({ profile }: { profile: StudentProfile }) {
  const query = useStudentReports(profile.id)
  const remove = useDeleteDraft()
  const navigate = useNavigate()
  const [creating, setCreating] = useState(false)
  const [deleting, setDeleting] = useState<string | null>(null)
  const base = `${useManageBase()}/students/${profile.id}/reports`
  const noClass = profile.class_id === null

  return (
    <OverviewCard
      id="student-reports"
      title="Báo cáo học tập"
      icon={FileText}
      action={
        <Button type="button" size="sm" disabled={noClass} onClick={() => setCreating(true)}>
          Tạo báo cáo
        </Button>
      }
    >
      <p className="text-muted-foreground mb-4 text-sm">
        {noClass
          ? 'Học viên chưa có lớp nên chưa tạo được báo cáo mới. Xếp lớp cho em trước.'
          : 'Số liệu lấy tự động theo kỳ, bạn viết thêm nhận xét, chốt rồi in hoặc lưu PDF để gửi học viên.'}
      </p>
      <QueryBlock query={query} fallback="Không tải được danh sách báo cáo.">
        {(reports) =>
          reports.length === 0 ? (
            <p className="text-sm">Chưa có báo cáo nào.</p>
          ) : (
            <ul>
              {reports.map((r) => (
                <ReportRow
                  key={r.id}
                  report={r}
                  currentClassId={profile.class_id}
                  to={`${base}/${r.id}`}
                  onDelete={() => {
                    remove.reset()
                    setDeleting(r.id)
                  }}
                />
              ))}
            </ul>
          )
        }
      </QueryBlock>
      {creating && (
        <CreateReportDialog
          profile={profile}
          onClose={() => setCreating(false)}
          onCreated={(id, created) => navigate(`${base}/${id}`, { state: { existingDraft: !created } })}
        />
      )}
      {deleting !== null && (
        <ConfirmReportDialog
          title="Xoá bản nháp?"
          body="Nhận xét đã viết trong bản nháp này sẽ mất hẳn. Các báo cáo đã chốt vẫn còn."
          confirm="Xoá bản nháp"
          destructive
          pending={remove.isPending}
          error={remove.error}
          onConfirm={() => remove.mutate(deleting, { onSuccess: () => setDeleting(null) })}
          onClose={() => setDeleting(null)}
        />
      )}
    </OverviewCard>
  )
}
