import { DialogFrame } from '@/components/dialog-frame'
import { Button } from '@/components/ui/button'
import { ErrorNote } from '../../components/error-note'
import { useDeleteBook } from '../use-vocab-books'
import type { VocabBook } from '../vocab-books-api'

export function BookDeleteDialog({ book, onClose }: { book: VocabBook; onClose: () => void }) {
  const remove = useDeleteBook()

  return (
    <DialogFrame open onOpenChange={(open) => !open && onClose()} title={`Xoá sổ ${book.name}?`}>
      <div className="space-y-4">
        <p className="text-sm">
          Học viên không còn thấy sổ này để học từ mới. Từ các em đã học vẫn được giữ cùng lịch ôn. Nếu chỉ muốn tạm cất, hãy
          chuyển sổ sang Ẩn.
        </p>
        <ErrorNote error={remove.error} fallback="Xoá thất bại." />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Huỷ
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={remove.isPending}
            onClick={() => remove.mutate(book.id, { onSuccess: onClose })}
          >
            {remove.isPending ? 'Đang xoá…' : 'Xoá sổ'}
          </Button>
        </div>
      </div>
    </DialogFrame>
  )
}
