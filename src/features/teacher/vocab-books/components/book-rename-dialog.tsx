import { useState } from 'react'
import { DialogFrame } from '@/components/dialog-frame'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { collapseSpaces } from '@/lib/vocab/vocab-text'
import { ErrorNote } from '../../components/error-note'
import { useRenameBook } from '../use-vocab-books'
import type { VocabBook } from '../vocab-books-api'

export function BookRenameDialog({ book, onClose }: { book: VocabBook; onClose: () => void }) {
  const [draft, setDraft] = useState(book.name)
  const rename = useRenameBook()
  const name = collapseSpaces(draft)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (name === '' || rename.isPending) return
    rename.mutate({ bookId: book.id, name }, { onSuccess: onClose })
  }

  return (
    <DialogFrame open onOpenChange={(open) => !open && onClose()} title="Đổi tên sổ">
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="book-name">Tên sổ</Label>
          <Input id="book-name" autoFocus required maxLength={80} value={draft} onChange={(e) => setDraft(e.target.value)} />
          <p className="text-muted-foreground text-xs">Lần sau nhập file cho sổ này thì đặt đúng tên mới.</p>
        </div>
        <ErrorNote error={rename.error} fallback="Lưu thất bại." />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Huỷ
          </Button>
          <Button type="submit" disabled={name === '' || rename.isPending}>
            {rename.isPending ? 'Đang lưu…' : 'Lưu'}
          </Button>
        </div>
      </form>
    </DialogFrame>
  )
}
