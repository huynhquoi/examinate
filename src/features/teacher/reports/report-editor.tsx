import { useState } from 'react'
import { LeaveAttemptConfirmDialog } from '@/components/leave-attempt-confirm-dialog'
import { Button } from '@/components/ui/button'
import { useLeaveAttemptGuard } from '@/hooks/use-leave-attempt-guard'
import { ErrorNote } from '../components/error-note'
import { ConfirmReportDialog } from './confirm-report-dialog'
import { PRINT_HINT, PrintButton } from './print-button'
import { formOf, periodProblem, sameForm } from './report-draft-form'
import { ReportDraftFields } from './report-draft-fields'
import { ReportSheet } from './report-sheet'
import type { Report, ReportData } from './report-types'
import { useFinalizeReport, useSaveReport } from './use-reports'

type Props = {
  report: Report
  data: ReportData
  oldClass: boolean
  onPrint: () => void
  reload: () => Promise<Report | undefined>
}

export function ReportEditor({ report, data, oldClass, onPrint, reload }: Props) {
  const [form, setForm] = useState(() => formOf(report))
  const [confirming, setConfirming] = useState(false)
  const [reloading, setReloading] = useState(false)
  const save = useSaveReport(report.id)
  const finalize = useFinalizeReport(report.id)
  const dirty = !sameForm(form, formOf(report))
  const guard = useLeaveAttemptGuard(dirty)
  const busy = save.isPending || reloading
  const dirtyHint = oldClass
    ? 'Phần vừa gõ không lưu được nữa. Chép lại chữ cần giữ rồi bấm Tải bản mới nhất.'
    : 'Có thay đổi chưa lưu. Nhận xét đang gõ hiện ngay ở cuối tờ báo cáo bên dưới; kỳ báo cáo và bài đầu ra chỉ cập nhật sau khi lưu. Lưu nháp rồi mới in hoặc chốt được.'

  const onSave = () =>
    save.mutate({ ...form, updatedAt: report.updated_at }, { onSuccess: (fresh) => setForm(formOf(fresh)) })

  const onReload = async () => {
    if (dirty && !window.confirm('Tải bản mới nhất sẽ bỏ chữ bạn chưa lưu. Tiếp tục?')) return
    setReloading(true)
    const fresh = await reload()
    setReloading(false)
    if (fresh === undefined) return
    save.reset()
    finalize.reset()
    setForm(formOf(fresh))
  }

  // The sheet shows the comments being typed: the browser's own print command works before a save too.
  return (
    <>
      <section aria-label="Soạn báo cáo" className="border-border bg-card space-y-5 rounded-xl border-[1.5px] p-5 print:hidden">
        {oldClass && (
          <p role="status" className="text-sm">
            Học viên đã chuyển lớp nên bản nháp của lớp cũ chỉ còn xem được. Muốn gửi báo cáo thì tạo bản mới ở lớp hiện tại.
          </p>
        )}
        <ReportDraftFields form={form} data={data} disabled={busy || oldClass} onChange={setForm} />
        <ErrorNote error={save.error} fallback="Không lưu được bản nháp." />
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" onClick={onSave} disabled={busy || oldClass || !dirty || periodProblem(form.from, form.to) !== null}>
            {save.isPending ? 'Đang lưu…' : 'Lưu nháp'}
          </Button>
          <PrintButton onPrint={onPrint} disabled={busy || dirty} />
          <Button type="button" variant="outline" disabled={busy || oldClass || dirty} onClick={() => setConfirming(true)}>
            Chốt báo cáo
          </Button>
          {(save.error || finalize.error || (oldClass && dirty)) && (
            <Button type="button" variant="outline" disabled={busy} onClick={() => void onReload()}>
              Tải bản mới nhất
            </Button>
          )}
        </div>
        <p role="status" className="text-muted-foreground text-xs">
          {dirty ? dirtyHint : `Đã lưu. ${PRINT_HINT}`}
        </p>
      </section>

      <ReportSheet report={{ ...report, comments: form.comments }} data={data} unsaved={dirty} />

      {confirming && (
        <ConfirmReportDialog
          title="Chốt báo cáo?"
          body={`Số liệu và nhận xét được giữ nguyên như lúc chốt, không sửa hay xoá được nữa.${
            data.final === null ? ' Bạn chưa chọn bài đầu ra.' : ''
          } Muốn thay đổi thì tạo bản mới từ bản đã chốt.`}
          confirm="Chốt báo cáo"
          pending={finalize.isPending}
          error={finalize.error}
          onConfirm={() => finalize.mutate(report.updated_at)}
          onClose={() => setConfirming(false)}
        />
      )}
      <LeaveAttemptConfirmDialog {...guard.dialogProps} description="Nhận xét và thay đổi chưa lưu sẽ mất." />
    </>
  )
}
