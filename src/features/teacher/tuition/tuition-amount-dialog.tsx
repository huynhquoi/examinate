import { useState, type ReactNode } from 'react'
import { DialogFrame } from '@/components/dialog-frame'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ErrorNote } from '../components/error-note'
import { formatVnd, parseVnd } from './format-vnd'
import type { TuitionStudent } from './use-class-tuition'
import { useSetClassFee, useSetOverride } from './use-tuition-mutations'
import { VndField } from './vnd-field'

const asText = (amount: number | null) => (amount === null ? '' : String(amount))

type FrameProps = {
  title: string
  fieldId: string
  label: string
  initial: number | null
  pending: boolean
  error: unknown
  canSave?: boolean
  clearLabel: string | null
  onSave: (amount: number | null) => void
  onClose: () => void
  children: ReactNode
}

function AmountDialog({ title, fieldId, label, initial, pending, error, canSave = true, clearLabel, onSave, onClose, children }: FrameProps) {
  const [value, setValue] = useState(() => asText(initial))
  const amount = parseVnd(value)
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (amount !== null && canSave && !pending) onSave(amount)
  }
  return (
    <DialogFrame open keepOnOutsideClick onOpenChange={(open) => !open && !pending && onClose()} title={title}>
      <form onSubmit={submit} className="space-y-4">
        <VndField id={fieldId} label={label} value={value} onChange={setValue} disabled={pending} />
        {children}
        <ErrorNote error={error} fallback="Lưu học phí thất bại." />
        <div className="flex flex-wrap justify-end gap-2">
          {clearLabel !== null && (
            <Button type="button" variant="ghost" className="mr-auto" disabled={pending} onClick={() => onSave(null)}>
              {clearLabel}
            </Button>
          )}
          <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
            Huỷ
          </Button>
          <Button type="submit" disabled={amount === null || !canSave || pending}>
            {pending ? 'Đang lưu…' : 'Lưu'}
          </Button>
        </div>
      </form>
    </DialogFrame>
  )
}

export function ClassFeeDialog({ classId, fee, onClose }: { classId: string; fee: number | null; onClose: () => void }) {
  const save = useSetClassFee()
  return (
    <AmountDialog
      title="Học phí của lớp"
      fieldId="class-tuition-fee"
      label="Học phí cả khoá, mỗi học viên"
      initial={fee}
      pending={save.isPending}
      error={save.error}
      clearLabel={fee === null ? null : 'Bỏ học phí'}
      onSave={(amount) => save.mutate({ classId, fee: amount }, { onSuccess: onClose })}
      onClose={onClose}
    >
      <p className="text-muted-foreground text-xs">
        Áp dụng cho mọi em không có mức riêng. Đổi mức thì số còn nợ tính lại ngay, các khoản đã ghi giữ nguyên.
      </p>
    </AmountDialog>
  )
}

type OverrideProps = { classId: string; classFee: number | null; student: TuitionStudent; onClose: () => void }

export function OverrideDialog({ classId, classFee, student, onClose }: OverrideProps) {
  const [reason, setReason] = useState(student.override_reason ?? '')
  const save = useSetOverride()
  const target = { classId, studentId: student.student_id }
  return (
    <AmountDialog
      title={`Mức riêng: ${student.full_name}`}
      fieldId="tuition-override"
      label="Học phí của em này"
      initial={student.has_override ? student.due : null}
      pending={save.isPending}
      error={save.error}
      canSave={reason.trim() !== ''}
      clearLabel={student.has_override ? 'Bỏ mức riêng' : null}
      onSave={(amount) =>
        save.mutate({ ...target, amount, reason: amount === null ? null : reason.trim() }, { onSuccess: onClose })
      }
      onClose={onClose}
    >
      <p className="text-muted-foreground text-xs">
        {classFee === null ? 'Lớp chưa đặt học phí.' : `Học phí của lớp: ${formatVnd(classFee)}.`} Nhập 0 nếu miễn phí.
      </p>
      <div className="space-y-1.5">
        <Label htmlFor="tuition-override-reason">Lý do</Label>
        <Textarea
          id="tuition-override-reason"
          required
          maxLength={300}
          value={reason}
          disabled={save.isPending}
          onChange={(e) => setReason(e.target.value)}
        />
      </div>
    </AmountDialog>
  )
}
