import { useState } from 'react'
import { DialogFrame } from '@/components/dialog-frame'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useCreateClass, useRenameClass } from '../use-classes'
import { ErrorNote } from './error-note'

type Props = {
  // null creates a class; otherwise renames this one.
  target: { id: string; name: string } | null
  onClose: () => void
}

export function ClassNameDialog({ target, onClose }: Props) {
  const [name, setName] = useState(target?.name ?? '')
  const create = useCreateClass()
  const rename = useRenameClass()
  const pending = create.isPending || rename.isPending
  const trimmed = name.trim()

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (trimmed === '' || pending) return
    if (target === null) create.mutate(trimmed, { onSuccess: onClose })
    else rename.mutate({ id: target.id, name: trimmed }, { onSuccess: onClose })
  }

  return (
    <DialogFrame open onOpenChange={(open) => !open && onClose()} title={target === null ? 'Tạo lớp' : 'Đổi tên lớp'}>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="class-name">Tên lớp</Label>
          <Input id="class-name" autoFocus required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <ErrorNote error={create.error ?? rename.error} fallback="Lưu thất bại." />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Huỷ
          </Button>
          <Button type="submit" disabled={trimmed === '' || pending}>
            {pending ? 'Đang lưu…' : 'Lưu'}
          </Button>
        </div>
      </form>
    </DialogFrame>
  )
}
