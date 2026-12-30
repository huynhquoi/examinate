import { useState } from 'react'
import { Pencil } from 'lucide-react'
import { DialogFrame } from '@/components/dialog-frame'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ErrorNote } from '../components/error-note'
import { useSetStudentGoal } from './use-student-goal'

type Props = { studentId: string; name: string; target: number | null }

export function StudentGoalEditor(props: Props) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="tabular-nums"
        aria-label={props.target === null ? `Đặt mục tiêu điểm cho ${props.name}` : `Mục tiêu ${props.target}, sửa mục tiêu của ${props.name}`}
        onClick={() => setOpen(true)}
      >
        {props.target ?? 'Đặt'}
        <Pencil aria-hidden className="size-3.5 opacity-60" />
      </Button>
      {open && <GoalDialog {...props} onClose={() => setOpen(false)} />}
    </>
  )
}

function GoalDialog({ studentId, name, target, onClose }: Props & { onClose: () => void }) {
  const [value, setValue] = useState(target === null ? '' : String(target))
  const save = useSetStudentGoal()
  const next = Number(value)
  const valid = Number.isInteger(next) && next >= 10 && next <= 990 && next % 5 === 0
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (valid && !save.isPending) save.mutate({ studentId, target: next }, { onSuccess: onClose })
  }

  return (
    <DialogFrame open onOpenChange={(open) => !open && !save.isPending && onClose()} title={`Mục tiêu điểm: ${name}`}>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="student-goal">Tổng điểm TOEIC</Label>
          <Input
            id="student-goal"
            type="number"
            inputMode="numeric"
            required
            min={10}
            max={990}
            step={5}
            value={value}
            disabled={save.isPending}
            aria-describedby="student-goal-hint"
            onChange={(e) => setValue(e.target.value)}
          />
          <p id="student-goal-hint" className="text-muted-foreground text-xs">
            Từ 10 đến 990, chia hết cho 5. Học viên không thấy mục tiêu này.
          </p>
        </div>
        <ErrorNote error={save.error} fallback="Lưu mục tiêu thất bại." />
        <div className="flex flex-wrap justify-end gap-2">
          {target !== null && (
            <Button
              type="button"
              variant="ghost"
              className="mr-auto"
              disabled={save.isPending}
              onClick={() => save.mutate({ studentId, target: null }, { onSuccess: onClose })}
            >
              Bỏ mục tiêu
            </Button>
          )}
          <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
            Huỷ
          </Button>
          <Button type="submit" disabled={!valid || save.isPending}>
            {save.isPending ? 'Đang lưu…' : 'Lưu'}
          </Button>
        </div>
      </form>
    </DialogFrame>
  )
}
