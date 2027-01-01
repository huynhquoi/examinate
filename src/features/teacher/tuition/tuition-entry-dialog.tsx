import { useState } from 'react'
import { DialogFrame } from '@/components/dialog-frame'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ErrorNote } from '../components/error-note'
import { vnToday } from '../reports/report-format'
import { formatVnd, parseVnd } from './format-vnd'
import { METHOD_LABELS } from './tuition-labels'
import type { EntryKind, PayMethod, TuitionStudent } from './use-class-tuition'
import { useAddEntry } from './use-tuition-mutations'
import { VndField } from './vnd-field'

const MIN_DAY = '2020-01-01'
const METHODS = Object.entries(METHOD_LABELS) as [PayMethod, string][]

type Props = { classId: string; student: TuitionStudent; kind: EntryKind; onClose: () => void }

export function TuitionEntryDialog({ classId, student, kind, onClose }: Props) {
  // One id per opened dialog: pressing save again after a lost connection must not add a second row.
  const [requestId] = useState(() => crypto.randomUUID())
  const [today] = useState(vnToday)
  const refund = kind === 'refund'
  const overpaid = student.due === null ? 0 : student.overpaid
  const suggested = refund ? overpaid : student.outstanding
  const [value, setValue] = useState(suggested > 0 ? String(suggested) : '')
  const [paidOn, setPaidOn] = useState(today)
  const [method, setMethod] = useState<PayMethod>('cash')
  const [note, setNote] = useState('')
  const save = useAddEntry()

  const amount = parseVnd(value)
  // After a failed save the refund may already be counted in `net`: let the same request be resent, the server checks the cap.
  const problem =
    amount === 0
      ? 'Số tiền phải lớn hơn 0.'
      : refund && !save.isError && amount !== null && amount > student.net
        ? `Em này mới đóng ${formatVnd(student.net)}, không hoàn quá số đó.`
        : null
  const ready = amount !== null && problem === null && paidOn !== ''
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!ready || save.isPending) return
    save.mutate(
      { requestId, classId, studentId: student.student_id, kind, amount, paidOn, method, note: note.trim() },
      { onSuccess: onClose },
    )
  }

  return (
    <DialogFrame
      open
      keepOnOutsideClick
      onOpenChange={(open) => !open && !save.isPending && onClose()}
      title={`${refund ? 'Hoàn tiền' : 'Ghi đóng'}: ${student.full_name}`}
    >
      <form onSubmit={submit} className="space-y-4">
        <p className="text-muted-foreground text-sm">
          Đã đóng {formatVnd(student.net)}
          {student.outstanding > 0 && `, còn nợ ${formatVnd(student.outstanding)}`}
          {overpaid > 0 && `, đóng thừa ${formatVnd(overpaid)}`}.
        </p>
        <VndField id="tuition-amount" label="Số tiền" value={value} onChange={setValue} disabled={save.isPending} problem={problem} />
        <div className="space-y-1.5">
          <Label htmlFor="tuition-paid-on">{refund ? 'Ngày hoàn' : 'Ngày đóng'}</Label>
          <Input
            id="tuition-paid-on"
            type="date"
            required
            min={MIN_DAY}
            max={today}
            value={paidOn}
            disabled={save.isPending}
            onChange={(e) => setPaidOn(e.target.value)}
          />
        </div>
        <fieldset disabled={save.isPending} className="space-y-1.5">
          <legend className="mb-1.5 text-sm font-medium">Hình thức</legend>
          <div className="flex flex-wrap gap-4">
            {METHODS.map(([option, label]) => (
              <label key={option} className="flex items-center gap-2 text-sm pointer-coarse:min-h-11">
                <input
                  type="radio"
                  name="tuition-method"
                  className="accent-primary size-4"
                  checked={method === option}
                  onChange={() => setMethod(option)}
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="space-y-1.5">
          <Label htmlFor="tuition-note">Ghi chú (không bắt buộc)</Label>
          <Textarea id="tuition-note" maxLength={300} value={note} disabled={save.isPending} onChange={(e) => setNote(e.target.value)} />
        </div>
        <ErrorNote error={save.error} fallback="Lưu khoản tiền thất bại." />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
            Huỷ
          </Button>
          <Button type="submit" disabled={!ready || save.isPending}>
            {save.isPending ? 'Đang lưu…' : refund ? 'Ghi khoản hoàn' : 'Ghi khoản đóng'}
          </Button>
        </div>
      </form>
    </DialogFrame>
  )
}
