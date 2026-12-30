import { DialogFrame } from '@/components/dialog-frame'
import { Button } from '@/components/ui/button'
import { ErrorNote } from '../components/error-note'

type Props = {
  title: string
  body: string
  confirm: string
  destructive?: boolean
  pending: boolean
  error: unknown
  onConfirm: () => void
  onClose: () => void
}

export function ConfirmReportDialog({ title, body, confirm, destructive, pending, error, onConfirm, onClose }: Props) {
  return (
    <DialogFrame open onOpenChange={(open) => !open && !pending && onClose()} title={title}>
      <div className="space-y-4">
        <p className="text-sm">{body}</p>
        <ErrorNote error={error} fallback="Không thực hiện được. Thử lại." />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
            Huỷ
          </Button>
          <Button type="button" variant={destructive ? 'destructive' : 'default'} onClick={onConfirm} disabled={pending}>
            {pending ? 'Đang xử lý…' : confirm}
          </Button>
        </div>
      </div>
    </DialogFrame>
  )
}
