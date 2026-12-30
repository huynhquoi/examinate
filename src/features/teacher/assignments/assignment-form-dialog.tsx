import { useState } from 'react'
import { DialogFrame } from '@/components/dialog-frame'
import { FilterChip } from '@/components/filter-chip'
import { Button } from '@/components/ui/button'
import { ErrorNote } from '../components/error-note'
import { useClassOptions } from '../people/use-people'
import { useClasses, useClassListStats } from '../use-classes'
import { AssignmentClassPicker, MAX_CLASSES } from './assignment-class-picker'
import { AssignmentDueField } from './assignment-due-field'
import { AssignmentPartsField } from './assignment-parts-field'
import { daysFromToday, type AssignmentKind } from './assignment-status'
import { AssignmentTargetPicker } from './assignment-target-picker'
import { AssignmentWordsField } from './assignment-words-field'
import { useAssignmentForm } from './use-assignment-form'
import { useCreateAssignment, type AssignmentDetail } from './use-assignments'

const KINDS: { value: AssignmentKind; label: string; pick: string }[] = [
  { value: 'exam', label: 'Đề thi', pick: 'Đề' },
  { value: 'vocab_book', label: 'Sổ từ vựng', pick: 'Sổ từ' },
]

type Props = {
  // Fixed on a class page; null shows the class picker.
  classId: string | null
  copy?: { from: AssignmentDetail; toSameClass: boolean }
  onClose: () => void
}

export function AssignmentFormDialog({ classId, copy, onClose }: Props) {
  const [picked, setPicked] = useState<string[]>(copy?.toSameClass ? [copy.from.class_id] : [])
  const form = useAssignmentForm(copy?.from)
  const classes = useClasses()
  const classOptions = useClassOptions()
  const stats = useClassListStats()
  const create = useCreateAssignment()

  const openClasses = classOptions.options?.filter((c) => !c.ended)
  // Checked against the live list: a class may have ended since it was picked.
  const classIds = classId === null ? picked.filter((id) => openClasses?.some((c) => c.id === id)) : [classId]
  const sizeOf = (id: string) => stats.data?.get(id)?.student_count ?? classes.data?.find((c) => c.id === id)?.studentCount
  const receiver = classes.data?.find((c) => c.id === classId)
  const pickedSize = classes.data && classIds.reduce((sum, id) => sum + (sizeOf(id) ?? 0), 0)
  const ready = form.content !== null && classIds.length > 0 && classIds.length <= MAX_CLASSES
  const busy = create.isPending

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!ready || form.content === null || busy) return
    create.mutate({ classIds, ...form.content }, { onSuccess: onClose })
  }

  return (
    <DialogFrame open onOpenChange={(open) => !open && !busy && onClose()} title={copy ? 'Giao lại bài' : 'Giao bài'}>
      <form onSubmit={submit} className="space-y-4">
        {classId === null && (
          <AssignmentClassPicker
            options={openClasses}
            error={classOptions.error}
            value={classIds}
            studentCount={pickedSize}
            disabled={busy}
            onChange={setPicked}
          />
        )}
        {copy?.toSameClass && copy.from.class_ended && (
          <p className="text-muted-foreground text-sm">Lớp {copy.from.class_name} đã kết thúc nên không nhận bài mới.</p>
        )}
        {receiver && (
          <p className="bg-muted rounded-lg px-3 py-2 text-sm">
            Cả lớp <strong className="font-semibold">{receiver.name}</strong> ({sizeOf(receiver.id)} học viên) sẽ nhận bài
            này.
          </p>
        )}
        <div role="tablist" aria-label="Loại bài giao" className="flex gap-2">
          {KINDS.map((k) => (
            <FilterChip
              key={k.value}
              active={form.kind === k.value}
              disabled={busy}
              onClick={() => form.chooseKind(k.value)}
            >
              {k.label}
            </FilterChip>
          ))}
        </div>
        {form.targets.isPending && <p className="text-muted-foreground text-sm">Đang tải…</p>}
        {form.sourceGone && (
          <p className="text-muted-foreground text-sm">
            <strong className="font-semibold">{copy?.from.target_name}</strong> đang ẩn hoặc không còn nữa. Chọn nội dung
            khác.
          </p>
        )}
        {form.targets.data && (
          <AssignmentTargetPicker
            key={form.kind}
            label={KINDS.find((k) => k.value === form.kind)!.pick}
            targets={form.options}
            value={form.targetId}
            disabled={busy}
            onChange={form.chooseTarget}
          />
        )}
        {form.kind === 'exam' && <AssignmentPartsField value={form.parts} disabled={busy} onChange={form.setParts} />}
        {form.kind === 'vocab_book' && (
          <AssignmentWordsField
            value={form.words}
            max={form.maxWords}
            disabled={!form.hasTarget || busy}
            onChange={form.setWords}
          />
        )}
        <AssignmentDueField value={form.due} min={daysFromToday(0)} disabled={busy} onChange={form.setDue} />
        <ErrorNote error={create.error ?? form.targets.error} fallback="Giao bài thất bại." />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            Huỷ
          </Button>
          <Button type="submit" disabled={!ready || busy}>
            {busy ? 'Đang giao…' : 'Giao bài'}
          </Button>
        </div>
      </form>
    </DialogFrame>
  )
}
