import { AlertDialog } from 'radix-ui'
import { buttonVariants } from '@/components/ui/button'
import { FULL_TEST_SECONDS } from '@/lib/toeic-constants'
import type { PracticeExamCard } from '../practice-types'

type Props = {
  exam: Pick<PracticeExamCard, 'title' | 'questionCount'> | null
  onCancel: () => void
  onStart: () => void
}

export function FullTestConfirmDialog({ exam, onCancel, onStart }: Props) {
  return (
    <AlertDialog.Root
      open={exam !== null}
      onOpenChange={(next) => {
        if (!next) onCancel()
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-black/50 data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-lg border border-border bg-background p-6 shadow-lg outline-none data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95">
          <AlertDialog.Title className="text-lg font-semibold wrap-break-word">
            Làm full test: {exam?.title}
          </AlertDialog.Title>
          <AlertDialog.Description asChild>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
              <li>{exam?.questionCount} câu (Nghe + Đọc)</li>
              <li>Đồng hồ {FULL_TEST_SECONDS / 60} phút chạy liên tục, hết giờ tự nộp</li>
              <li>Audio tự phát theo thứ tự, không tua lại được</li>
              <li>F5 hoặc đóng tab: mất đáp án đang làm, nhưng đồng hồ vẫn chạy</li>
            </ul>
          </AlertDialog.Description>
          <div className="mt-6 flex justify-end gap-2">
            <AlertDialog.Cancel className={buttonVariants({ variant: 'outline' })}>Huỷ</AlertDialog.Cancel>
            <AlertDialog.Action
              className={buttonVariants()}
              onClick={(event) => {
                // Prevent the default close so onOpenChange does not also fire onCancel after onStart.
                event.preventDefault()
                onStart()
              }}
            >
              Bắt đầu
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}
