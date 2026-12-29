import { useState } from 'react'
import { DialogFrame } from '@/components/dialog-frame'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ErrorNote } from '../components/error-note'
import { useCreateTag, useTags } from '../use-exam-tags'
import { useTagExams } from './use-exam-bulk'

type Props = { examIds: string[]; onDone: () => void; onClose: () => void }

export function TagExamsDialog({ examIds: ticked, onDone, onClose }: Props) {
  const [examIds] = useState(ticked)
  const [name, setName] = useState('')
  const tags = useTags()
  const createTag = useCreateTag()
  const tagExams = useTagExams()
  const pending = createTag.isPending || tagExams.isPending

  const wanted = name.trim().toLowerCase()
  const existing = tags.data?.find((t) => t.name.toLowerCase() === wanted)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (wanted === '' || pending) return
    const assign = (tagId: string) => tagExams.mutate({ examIds, tagId }, { onSuccess: onDone })
    if (existing) assign(existing.id)
    else createTag.mutate(name, { onSuccess: (tag) => assign(tag.id) })
  }

  return (
    <DialogFrame open onOpenChange={(open) => !open && !pending && onClose()} title={`Gắn tag cho ${examIds.length} đề`}>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="bulk-tag">Tag</Label>
          <Input
            id="bulk-tag"
            list="bulk-tag-options"
            autoComplete="off"
            maxLength={40}
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={pending}
            placeholder="Chọn tag có sẵn hoặc gõ tag mới"
          />
          <datalist id="bulk-tag-options">
            {(tags.data ?? []).map((t) => (
              <option key={t.id} value={t.name} />
            ))}
          </datalist>
          {wanted !== '' && tags.data !== undefined && !existing && (
            <p className="text-muted-foreground text-sm">Chưa có tag này, sẽ tạo mới.</p>
          )}
        </div>
        <ErrorNote error={createTag.error ?? tagExams.error} fallback="Gắn tag thất bại." />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
            Huỷ
          </Button>
          <Button type="submit" disabled={wanted === '' || pending}>
            {pending ? 'Đang gắn…' : 'Gắn tag'}
          </Button>
        </div>
      </form>
    </DialogFrame>
  )
}
