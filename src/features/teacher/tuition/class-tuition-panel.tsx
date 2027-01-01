import { useState } from 'react'
import { Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ErrorNote } from '../components/error-note'
import { formatVnd } from './format-vnd'
import { ClassFeeDialog, OverrideDialog } from './tuition-amount-dialog'
import { TuitionEntryDialog } from './tuition-entry-dialog'
import { TuitionHistoryDialog } from './tuition-history-dialog'
import { TuitionStudentTable, type TuitionAction } from './tuition-student-table'
import { TuitionTotalsTiles } from './tuition-totals-tiles'
import { useClassTuition, type TuitionStudent } from './use-class-tuition'

type OpenDialog = { action: 'fee' } | { action: TuitionAction; student: TuitionStudent }

export function ClassTuitionPanel({ classId }: { classId: string }) {
  const { data, error, isPending } = useClassTuition(classId)
  const [dialog, setDialog] = useState<OpenDialog | null>(null)
  const close = () => setDialog(null)

  if (isPending) return <p className="text-muted-foreground text-sm">Đang tải…</p>
  if (!data) return <ErrorNote error={error} fallback="Không tải được học phí của lớp." />

  const { tuition_fee: fee, totals, students } = data
  const members = students.filter((s) => s.is_member)
  const left = students.filter((s) => !s.is_member)
  const open = (action: TuitionAction, student: TuitionStudent) => setDialog({ action, student })
  // Latest figures after a refetch; a student gone from the list keeps the opened row, so a failed save never closes the dialog.
  const opened = dialog && dialog.action !== 'fee' ? dialog.student : undefined
  const target = opened && (students.find((s) => s.student_id === opened.student_id) ?? opened)

  return (
    <div className="space-y-6">
      <ErrorNote error={error} fallback="Không tải lại được học phí của lớp." />
      <div className="flex flex-wrap items-center gap-3">
        <p>
          {fee === null ? (
            <span className="text-muted-foreground">Chưa đặt học phí</span>
          ) : (
            <>
              Học phí của lớp: <strong className="tabular-nums">{formatVnd(fee)}</strong> mỗi em
            </>
          )}
        </p>
        <Button size="sm" variant={fee === null ? 'default' : 'outline'} onClick={() => setDialog({ action: 'fee' })}>
          <Pencil />
          {fee === null ? 'Đặt học phí' : 'Sửa học phí'}
        </Button>
      </div>
      <TuitionTotalsTiles totals={totals} />
      {totals.unset_count > 0 && (
        <p className="text-muted-foreground text-sm">{totals.unset_count} em chưa có mức học phí nên chưa tính vào Phải thu và Còn nợ.</p>
      )}
      <TuitionStudentTable caption="Học phí từng học viên" rows={members} onAction={open} />
      {left.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold">Đã rời lớp</h2>
          <p className="text-muted-foreground text-xs">Các khoản đã ghi vẫn tính vào Đã thu của lớp này.</p>
          <TuitionStudentTable left caption="Học phí của học viên đã rời lớp" rows={left} onAction={open} />
        </section>
      )}
      {dialog?.action === 'fee' && <ClassFeeDialog classId={classId} fee={fee} onClose={close} />}
      {target && dialog?.action === 'override' && (
        <OverrideDialog classId={classId} classFee={fee} student={target} onClose={close} />
      )}
      {target && dialog?.action === 'history' && <TuitionHistoryDialog classId={classId} student={target} onClose={close} />}
      {target && (dialog?.action === 'payment' || dialog?.action === 'refund') && (
        <TuitionEntryDialog classId={classId} kind={dialog.action} student={target} onClose={close} />
      )}
    </div>
  )
}
