import { DialogFrame } from '@/components/dialog-frame'
import { Button } from '@/components/ui/button'
import { ErrorNote } from '../components/error-note'
import { useDeleteClass, useSetClassEnded, type ClassRow } from '../use-classes'

export type ClassConfirmAction = 'end' | 'reopen' | 'delete'

const COPY: Record<ClassConfirmAction, { title: string; body: string; confirm: string }> = {
  end: {
    title: 'Kết thúc lớp',
    body: 'Lớp chuyển sang mục Đã kết thúc và không giao thêm bài được. Học viên vẫn vào học, vẫn làm được bài đã giao. Mở lại lớp lúc nào cũng được.',
    confirm: 'Kết thúc lớp',
  },
  reopen: { title: 'Mở lại lớp', body: 'Lớp trở lại mục Đang dạy và giao bài được như trước.', confirm: 'Mở lại lớp' },
  delete: { title: 'Xoá lớp', body: 'Lớp và mọi bài đã giao cho lớp bị xoá hẳn, không khôi phục được.', confirm: 'Xoá lớp' },
}

type Props = { row: ClassRow; action: ClassConfirmAction; onDeleted?: () => void; onClose: () => void }

export function ClassConfirmDialog({ row, action, onDeleted, onClose }: Props) {
  const setEnded = useSetClassEnded()
  const remove = useDeleteClass()
  const pending = setEnded.isPending || remove.isPending
  const copy = COPY[action]

  const run = () => {
    if (action !== 'delete') return setEnded.mutate({ id: row.id, ended: action === 'end' }, { onSuccess: onClose })
    remove.mutate(row.id, {
      onSuccess: () => {
        onClose()
        onDeleted?.()
      },
    })
  }

  return (
    <DialogFrame open onOpenChange={(open) => !open && !pending && onClose()} title={`${copy.title} ${row.name}?`}>
      <div className="space-y-4">
        <p className="text-sm">{copy.body}</p>
        <ErrorNote error={setEnded.error ?? remove.error} fallback="Không lưu được. Thử lại." />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
            Huỷ
          </Button>
          <Button type="button" variant={action === 'delete' ? 'destructive' : 'default'} onClick={run} disabled={pending}>
            {pending ? 'Đang lưu…' : copy.confirm}
          </Button>
        </div>
      </div>
    </DialogFrame>
  )
}
