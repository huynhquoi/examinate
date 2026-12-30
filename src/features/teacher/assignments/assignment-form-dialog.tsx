import { useState } from 'react'
import { DialogFrame } from '@/components/dialog-frame'
import { FilterChip } from '@/components/filter-chip'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ErrorNote } from '../components/error-note'
import { AssignmentClassSelect } from './assignment-class-select'
import { AssignmentDueField } from './assignment-due-field'
import { AssignmentPartsField } from './assignment-parts-field'
import { daysFromToday, endOfDay, type AssignmentKind } from './assignment-status'
import { AssignmentTargetPicker } from './assignment-target-picker'
import { useClasses, useClassListStats } from '../use-classes'
import { useAssignmentTargets, useCreateAssignment } from './use-assignments'

const KINDS: { value: AssignmentKind; label: string; pick: string }[] = [
  { value: 'exam', label: 'Đề thi', pick: 'Đề' },
  { value: 'vocab_book', label: 'Sổ từ vựng', pick: 'Sổ từ' },
]
const DEFAULT_WORDS = 20

type Props = {
  // Fixed on a class page; null lets the admin pick.
  classId: string | null
  onClose: () => void
}

export function AssignmentFormDialog({ classId, onClose }: Props) {
  const [pickedClass, setPickedClass] = useState('')
  const [kind, setKind] = useState<AssignmentKind>('exam')
  const [targetId, setTargetId] = useState('')
  const [parts, setParts] = useState<number[] | null>(null)
  const [words, setWords] = useState('')
  const [due, setDue] = useState(() => daysFromToday(7))
  const targets = useAssignmentTargets()
  const classes = useClasses()
  const stats = useClassListStats()
  const create = useCreateAssignment()

  const options = (targets.data ?? []).filter((t) => t.kind === kind)
  // Looked up again: a refetch can drop a target that was hidden meanwhile.
  const target = options.find((t) => t.id === targetId)
  const maxWords = target?.word_count ?? undefined
  const dueAt = endOfDay(due)
  const targetClass = classId ?? pickedClass
  const receiver = classes.data?.find((c) => c.id === targetClass)
  const receiverSize = stats.data?.get(targetClass)?.student_count ?? receiver?.studentCount
  const newWords = kind === 'vocab_book' ? Number(words) : null
  const wordsValid = newWords === null || (Number.isInteger(newWords) && newWords >= 1 && newWords <= (maxWords ?? 0))
  const partsValid = kind !== 'exam' || parts === null || parts.length > 0
  const ready = targetClass !== '' && target !== undefined && dueAt !== null && wordsValid && partsValid

  const chooseKind = (next: AssignmentKind) => {
    setKind(next)
    setTargetId('')
  }
  const chooseTarget = (id: string) => {
    setTargetId(id)
    const count = options.find((t) => t.id === id)?.word_count
    if (count) setWords(String(Math.min(Number(words) || DEFAULT_WORDS, count)))
  }
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!ready || create.isPending) return
    create.mutate(
      { classId: targetClass, kind, targetId: target.id, parts: kind === 'exam' ? parts : null, newWords, dueAt },
      { onSuccess: onClose },
    )
  }

  return (
    <DialogFrame open onOpenChange={(open) => !open && !create.isPending && onClose()} title="Giao bài">
      <form onSubmit={submit} className="space-y-4">
        {classId === null && (
          <AssignmentClassSelect value={pickedClass} disabled={create.isPending} onChange={setPickedClass} />
        )}
        {receiver && (
          <p className="bg-muted rounded-lg px-3 py-2 text-sm">
            Cả lớp <strong className="font-semibold">{receiver.name}</strong> ({receiverSize} học viên) sẽ nhận bài này.
          </p>
        )}
        <div role="tablist" aria-label="Loại bài giao" className="flex gap-2">
          {KINDS.map((k) => (
            <FilterChip
              key={k.value}
              active={kind === k.value}
              disabled={create.isPending}
              onClick={() => chooseKind(k.value)}
            >
              {k.label}
            </FilterChip>
          ))}
        </div>
        {targets.isPending && <p className="text-muted-foreground text-sm">Đang tải…</p>}
        {targets.data && (
          <AssignmentTargetPicker
            key={kind}
            label={KINDS.find((k) => k.value === kind)!.pick}
            targets={options}
            value={targetId}
            disabled={create.isPending}
            onChange={chooseTarget}
          />
        )}
        {kind === 'exam' && <AssignmentPartsField value={parts} disabled={create.isPending} onChange={setParts} />}
        {kind === 'vocab_book' && (
          <div className="space-y-1.5">
            <Label htmlFor="assignment-words">Số từ mới cần học</Label>
            <Input
              id="assignment-words"
              type="number"
              inputMode="numeric"
              required
              min={1}
              max={maxWords}
              value={words}
              disabled={target === undefined || create.isPending}
              onChange={(e) => setWords(e.target.value)}
            />
            <p className="text-muted-foreground text-xs">
              Chỉ tính từ học lần đầu sau khi giao. Em nào còn ít từ chưa học hơn số này thì học hết sổ là xong.
            </p>
          </div>
        )}
        <AssignmentDueField value={due} min={daysFromToday(0)} disabled={create.isPending} onChange={setDue} />
        <ErrorNote error={create.error ?? targets.error} fallback="Giao bài thất bại." />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={create.isPending}>
            Huỷ
          </Button>
          <Button type="submit" disabled={!ready || create.isPending}>
            {create.isPending ? 'Đang giao…' : 'Giao bài'}
          </Button>
        </div>
      </form>
    </DialogFrame>
  )
}
