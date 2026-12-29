import { useState } from 'react'
import { DialogFrame } from '@/components/dialog-frame'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import type { ClassRow } from '../use-classes'
import { staffName, useReassignClass, useStaffUsers } from '../people/use-people'
import { ErrorNote } from './error-note'

export function ClassReassignDialog({ target, onClose }: { target: ClassRow; onClose: () => void }) {
  const [teacherId, setTeacherId] = useState(target.teacherId)
  const staff = useStaffUsers(true)
  const reassign = useReassignClass()

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (teacherId === target.teacherId || reassign.isPending) return
    reassign.mutate({ classId: target.id, teacherId }, { onSuccess: onClose })
  }

  return (
    <DialogFrame open onOpenChange={(open) => !open && onClose()} title={`Chuyển giáo viên: ${target.name}`}>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="class-teacher">Giáo viên phụ trách</Label>
          <select
            id="class-teacher"
            value={teacherId}
            onChange={(e) => setTeacherId(e.target.value)}
            disabled={staff.data === undefined}
            className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-60 pointer-coarse:h-11 pointer-coarse:text-base"
          >
            {(staff.data ?? [])
              .filter((u) => !u.is_disabled || u.user_id === target.teacherId)
              .map((u) => (
                <option key={u.user_id} value={u.user_id}>
                  {staffName(u)} ({u.email})
                </option>
              ))}
          </select>
          <p className="text-muted-foreground text-xs">Giáo viên cũ không còn xem được học viên của lớp này.</p>
        </div>
        <ErrorNote error={reassign.error ?? staff.error} fallback="Lưu thất bại." />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Huỷ
          </Button>
          <Button type="submit" disabled={teacherId === target.teacherId || reassign.isPending}>
            {reassign.isPending ? 'Đang chuyển…' : 'Chuyển'}
          </Button>
        </div>
      </form>
    </DialogFrame>
  )
}
