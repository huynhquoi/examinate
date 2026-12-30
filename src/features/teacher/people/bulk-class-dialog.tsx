import { useState } from 'react'
import { DialogFrame } from '@/components/dialog-frame'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { ErrorNote } from '../components/error-note'
import { useClassOptions, useMoveStudents, type Person } from './use-people'

type Props = { students: Pick<Person, 'student_id' | 'class_id'>[]; onMoved: () => void; onClose: () => void }

export function BulkClassDialog({ students, onMoved, onClose }: Props) {
  // The list behind can refetch while this is open; the people being moved stay the ones that were ticked.
  const [people] = useState(students)
  const [classId, setClassId] = useState('')
  const classes = useClassOptions()
  const move = useMoveStudents()

  const leaving = people.filter((p) => p.class_id !== null && p.class_id !== classId).length
  const staying = people.filter((p) => p.class_id !== null && p.class_id === classId).length

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (classId === '' || move.isPending) return
    const studentIds = people.flatMap((p) => (p.student_id === null ? [] : [p.student_id]))
    move.mutate({ studentIds, classId }, { onSuccess: onMoved })
  }

  return (
    <DialogFrame
      open
      onOpenChange={(open) => !open && !move.isPending && onClose()}
      title={`Xếp lớp cho ${people.length} học viên`}
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="bulk-class">Lớp</Label>
          <select
            id="bulk-class"
            required
            value={classId}
            onChange={(e) => setClassId(e.target.value)}
            disabled={classes.options === undefined || move.isPending}
            className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-60 pointer-coarse:h-11 pointer-coarse:text-base"
          >
            <option value="">Chọn lớp</option>
            {(classes.options ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        {classId !== '' && leaving > 0 && (
          <p className="text-sm">
            <strong>{leaving} em đang ở lớp khác</strong> sẽ rời lớp đó. Giáo viên cũ không còn xem được các em này.
          </p>
        )}
        {staying > 0 && <p className="text-muted-foreground text-sm">{staying} em đã ở sẵn lớp này.</p>}
        <ErrorNote error={move.error ?? classes.error} fallback="Xếp lớp thất bại." />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={move.isPending}>
            Huỷ
          </Button>
          <Button type="submit" disabled={classId === '' || move.isPending}>
            {move.isPending ? 'Đang xếp…' : 'Xếp lớp'}
          </Button>
        </div>
      </form>
    </DialogFrame>
  )
}
