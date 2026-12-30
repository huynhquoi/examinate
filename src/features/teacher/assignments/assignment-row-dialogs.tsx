import { useState } from 'react'
import { DialogFrame } from '@/components/dialog-frame'
import { Button } from '@/components/ui/button'
import { ErrorNote } from '../components/error-note'
import { AssignmentDueField } from './assignment-due-field'
import { endOfDay, toDateInput } from './assignment-status'
import { useDeleteAssignment, useSetAssignmentDue, type AssignmentRow } from './use-assignments'

export type AssignmentRef = Pick<AssignmentRow, 'id' | 'class_name' | 'target_name' | 'due_at' | 'created_at'>

type Props = {
  row: AssignmentRef
  onClose: () => void
}

export function AssignmentDueDialog({ row, onClose }: Props) {
  const [due, setDue] = useState(() => toDateInput(new Date(row.due_at)))
  const save = useSetAssignmentDue()
  const dueAt = endOfDay(due)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (dueAt === null || save.isPending) return
    save.mutate({ id: row.id, dueAt }, { onSuccess: onClose })
  }

  return (
    <DialogFrame open onOpenChange={(open) => !open && !save.isPending && onClose()} title={`Đổi hạn: ${row.target_name}`}>
      <form onSubmit={submit} className="space-y-4">
        <AssignmentDueField
          value={due}
          min={toDateInput(new Date(row.created_at))}
          disabled={save.isPending}
          onChange={setDue}
        />
        <p className="text-muted-foreground text-sm">Đúng hạn hay trễ được tính lại theo hạn mới, kể cả bài đã nộp.</p>
        <ErrorNote error={save.error} fallback="Đổi hạn thất bại." />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
            Huỷ
          </Button>
          <Button type="submit" disabled={dueAt === null || save.isPending}>
            {save.isPending ? 'Đang lưu…' : 'Lưu hạn mới'}
          </Button>
        </div>
      </form>
    </DialogFrame>
  )
}

export function AssignmentDeleteDialog({ row, onClose, onDeleted = onClose }: Props & { onDeleted?: () => void }) {
  const remove = useDeleteAssignment()
  return (
    <DialogFrame open onOpenChange={(open) => !open && !remove.isPending && onClose()} title="Xoá bài giao?">
      <div className="space-y-4">
        <p className="text-sm">
          Bài <strong>{row.target_name}</strong> sẽ biến mất khỏi trang chủ của lớp {row.class_name}. Bài các em đã làm vẫn
          còn nguyên.
        </p>
        <ErrorNote error={remove.error} fallback="Xoá bài giao thất bại." />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={remove.isPending}>
            Huỷ
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={remove.isPending}
            onClick={() => remove.mutate(row.id, { onSuccess: onDeleted })}
          >
            {remove.isPending ? 'Đang xoá…' : 'Xoá bài giao'}
          </Button>
        </div>
      </div>
    </DialogFrame>
  )
}
