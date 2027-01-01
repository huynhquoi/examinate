import { useState } from 'react'
import { DialogFrame } from '@/components/dialog-frame'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { formatDateTime } from '../assignments/assignment-status'
import { ErrorNote } from '../components/error-note'
import { formatVnd } from './format-vnd'
import { formatPaidOn, KIND_LABELS, METHOD_LABELS } from './tuition-labels'
import { useTuitionEntries, type TuitionEntry, type TuitionStudent } from './use-class-tuition'
import { useVoidEntry } from './use-tuition-mutations'

type Props = { classId: string; student: TuitionStudent; onClose: () => void }

export function TuitionHistoryDialog({ classId, student, onClose }: Props) {
  const { data, error, isPending } = useTuitionEntries(classId, student.student_id)
  const [voiding, setVoiding] = useState<string | null>(null)
  const save = useVoidEntry()
  return (
    <DialogFrame open focusTitle keepOnOutsideClick={voiding !== null} onOpenChange={(open) => !open && !save.isPending && onClose()} title={`Lịch sử học phí: ${student.full_name}`}>
      <div className="space-y-4">
        <ErrorNote error={error} fallback="Không tải được lịch sử." />
        {isPending && <p className="text-muted-foreground text-sm">Đang tải…</p>}
        {data?.length === 0 && <p className="text-muted-foreground text-sm">Chưa có khoản nào.</p>}
        {data && data.length > 0 && (
          <ul className="divide-border divide-y">
            {data.map((entry) => (
              <li key={entry.id} className="space-y-2 py-3 first:pt-0">
                <EntrySummary entry={entry} />
                {entry.voided_at === null &&
                  (voiding === entry.id ? (
                    <VoidForm entry={entry} save={save} onClose={() => setVoiding(null)} />
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={`Huỷ khoản ${KIND_LABELS[entry.kind].toLowerCase()} ${formatVnd(entry.amount)} ngày ${formatPaidOn(entry.paid_on)}`}
                      disabled={save.isPending}
                      onClick={() => {
                        save.reset()
                        setVoiding(entry.id)
                      }}
                    >
                      Huỷ khoản này
                    </Button>
                  ))}
              </li>
            ))}
          </ul>
        )}
        <div className="flex justify-end">
          <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
            Đóng
          </Button>
        </div>
      </div>
    </DialogFrame>
  )
}

function EntrySummary({ entry }: { entry: TuitionEntry }) {
  const voided = entry.voided_at !== null
  return (
    <div className="space-y-1 text-sm">
      <div className={cn('flex flex-wrap items-center gap-2', voided && 'text-muted-foreground')}>
        <Badge variant={voided ? 'muted' : entry.kind === 'refund' ? 'listening' : 'success'}>{KIND_LABELS[entry.kind]}</Badge>
        <span className={cn('font-semibold tabular-nums', voided && 'line-through')}>{formatVnd(entry.amount)}</span>
        <span className={cn(voided && 'line-through')}>
          {formatPaidOn(entry.paid_on)} · {METHOD_LABELS[entry.method]}
        </span>
      </div>
      {entry.note && <p className="break-words whitespace-pre-line">{entry.note}</p>}
      <p className="text-muted-foreground text-xs">
        {entry.recorded_by_name ?? 'Tài khoản đã xoá'} ghi lúc {formatDateTime(entry.recorded_at)}
      </p>
      {entry.voided_at !== null && (
        <p className="text-xs break-words">
          Đã huỷ lúc {formatDateTime(entry.voided_at)} bởi {entry.voided_by_name ?? 'tài khoản đã xoá'}. Lý do: {entry.void_reason}
        </p>
      )}
    </div>
  )
}

type VoidFormProps = { entry: TuitionEntry; save: ReturnType<typeof useVoidEntry>; onClose: () => void }

function VoidForm({ entry, save, onClose }: VoidFormProps) {
  const [reason, setReason] = useState('')
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (reason.trim() !== '' && !save.isPending) save.mutate({ entryId: entry.id, reason: reason.trim() }, { onSuccess: onClose })
  }
  const fieldId = `void-reason-${entry.id}`
  return (
    <form onSubmit={submit} className="space-y-2">
      <Label htmlFor={fieldId}>Lý do huỷ</Label>
      <Textarea
        id={fieldId}
        autoFocus
        required
        maxLength={300}
        value={reason}
        disabled={save.isPending}
        onChange={(e) => setReason(e.target.value)}
      />
      <ErrorNote error={save.error} fallback="Huỷ khoản tiền thất bại." />
      <div className="flex justify-end gap-2">
        <Button type="button" size="sm" variant="outline" disabled={save.isPending} onClick={onClose}>
          Thôi
        </Button>
        <Button type="submit" size="sm" variant="destructive" disabled={reason.trim() === '' || save.isPending}>
          {save.isPending ? 'Đang huỷ…' : 'Huỷ khoản này'}
        </Button>
      </div>
    </form>
  )
}
