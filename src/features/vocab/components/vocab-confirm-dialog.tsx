import { useEffect, useState } from 'react'
import { AlertDialog } from 'radix-ui'
import { buttonVariants } from '@/components/ui/button'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import { PracticeRejectedError } from '@/features/practice/practice-api'

type Props = {
  open: boolean
  title: string
  description: string
  confirmLabel: string
  pendingLabel?: string
  onConfirm: () => Promise<void>
  onClose: () => void
}

export function VocabConfirmDialog({ open, title, description, confirmLabel, pendingLabel = 'Đang xoá…', onConfirm, onClose }: Props) {
  const guard = useSubmitGuard()
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) setError(null)
  }, [open])

  return (
    <AlertDialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-black/50 data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-1.5rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-lg border border-border bg-background p-6 shadow-lg outline-none data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95">
          <AlertDialog.Title className="text-lg font-semibold">{title}</AlertDialog.Title>
          <AlertDialog.Description className="text-muted-foreground mt-2 text-sm">{description}</AlertDialog.Description>
          {error && (
            <p role="alert" className="text-destructive mt-3 text-sm">
              {error}
            </p>
          )}
          <div className="mt-6 flex justify-end gap-2">
            <AlertDialog.Cancel className={buttonVariants({ variant: 'outline' })}>Huỷ</AlertDialog.Cancel>
            <AlertDialog.Action
              className={buttonVariants({ variant: 'destructive' })}
              disabled={guard.pending}
              onClick={(event) => {
                // Keep the dialog open until the request settles, so a failure can be shown in place.
                event.preventDefault()
                void guard.run(async () => {
                  try {
                    await onConfirm()
                    onClose()
                  } catch (err) {
                    setError(err instanceof PracticeRejectedError ? err.message : 'Không thực hiện được. Thử lại.')
                  }
                })
              }}
            >
              {guard.pending ? pendingLabel : confirmLabel}
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}
