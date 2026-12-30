import { useState } from 'react'
import { DialogFrame } from '@/components/dialog-frame'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ErrorNote } from '../components/error-note'
import type { ClassRow } from '../use-classes'
import { useSetClassDates } from './use-set-class-dates'

// Bounds catch a half-typed year such as 0027.
const MIN_DAY = '2000-01-01'
const MAX_DAY = '2100-12-31'

export function ClassDatesDialog({ target, onClose }: { target: ClassRow; onClose: () => void }) {
  const [startsOn, setStartsOn] = useState(target.startsOn ?? '')
  const [endsOn, setEndsOn] = useState(target.endsOn ?? '')
  const save = useSetClassDates()
  const reversed = startsOn !== '' && endsOn !== '' && endsOn < startsOn
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (reversed || save.isPending) return
    save.mutate({ id: target.id, startsOn: startsOn || null, endsOn: endsOn || null }, { onSuccess: onClose })
  }

  return (
    <DialogFrame open onOpenChange={(open) => !open && !save.isPending && onClose()} title={`Ngày học: ${target.name}`}>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="class-starts-on">Ngày bắt đầu</Label>
          <Input
            id="class-starts-on"
            type="date"
            min={MIN_DAY}
            max={MAX_DAY}
            value={startsOn}
            disabled={save.isPending}
            onChange={(e) => setStartsOn(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="class-ends-on">Ngày kết thúc dự kiến</Label>
          <Input
            id="class-ends-on"
            type="date"
            min={MIN_DAY}
            max={MAX_DAY}
            value={endsOn}
            disabled={save.isPending}
            aria-invalid={reversed}
            aria-describedby="class-ends-on-hint"
            onChange={(e) => setEndsOn(e.target.value)}
          />
          <p id="class-ends-on-hint" className="text-muted-foreground text-xs">
            Tới ngày này lớp không tự kết thúc. Để trống nếu chưa biết.
          </p>
          {reversed && (
            <p role="alert" className="text-destructive text-sm">
              Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.
            </p>
          )}
        </div>
        <ErrorNote error={save.error} fallback="Lưu ngày học thất bại." />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
            Huỷ
          </Button>
          <Button type="submit" disabled={reversed || save.isPending}>
            {save.isPending ? 'Đang lưu…' : 'Lưu'}
          </Button>
        </div>
      </form>
    </DialogFrame>
  )
}
