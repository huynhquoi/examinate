/**
 * Modal xác nhận rời trang làm bài — presentational THUẦN, KHÔNG biết `useBlocker`.
 * `open`/`onStay`/`onLeave` đến từ `dialogProps` của `useLeaveAttemptGuard`. Đặt
 * NGOÀI `src/components/ui/` vì đây là component nghiệp vụ (nội dung + hành vi cố
 * định cho đúng một tình huống), không phải khuôn UI dùng lại tự do như `sheet.tsx`.
 *
 * `AlertDialog` (khác `Dialog`) của `radix-ui`: mặc định KHÔNG đóng khi bấm ra ngoài
 * (`onPointerDownOutside`/`onInteractOutside` bị khoá cứng trong chính thư viện) và
 * tự đưa focus vào `Cancel` ("Ở lại") lúc mở — đúng yêu cầu phase-00 (Requirements:
 * "Ở lại" mặc định, Esc = "Ở lại") mà không cần code thêm.
 *
 * GOTCHA (CLAUDE.md, memory `button.tsx` không `forwardRef`): KHÔNG bọc
 * `asChild + <Button>` — dùng `buttonVariants()` thẳng lên `AlertDialog.Cancel`/
 * `AlertDialog.Action` như `app-shell-header.tsx` làm với `SheetTrigger`.
 *
 * `AlertDialog.Cancel`/`AlertDialog.Action` đều tự gọi `onOpenChange(false)` sau
 * `onClick` (radix `composeEventHandlers`, trừ khi `event.preventDefault()`) — Root
 * đã nối `onOpenChange(false)` → `onStay()` để phủ luôn cả Esc. `Action` ("Thoát")
 * vì vậy phải `preventDefault()` để không gọi `onStay()` thừa ngay sau `onLeave()`.
 */
import { AlertDialog } from 'radix-ui'
import { buttonVariants } from '@/components/ui/button'
import type { LeaveAttemptDialogProps } from '@/hooks/use-leave-attempt-guard'

export function LeaveAttemptConfirmDialog({ open, onStay, onLeave }: LeaveAttemptDialogProps) {
  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) onStay()
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-black/50 data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <AlertDialog.Content
          className="fixed top-1/2 left-1/2 z-50 w-full max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-lg border border-border bg-background p-6 shadow-lg outline-none data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95"
        >
          <AlertDialog.Title className="text-lg font-semibold">Bạn có chắc muốn thoát?</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-sm text-muted-foreground">
            Bài làm sẽ không được lưu.
          </AlertDialog.Description>
          <div className="mt-6 flex justify-end gap-2">
            <AlertDialog.Cancel className={buttonVariants({ variant: 'outline' })}>Ở lại</AlertDialog.Cancel>
            <AlertDialog.Action
              className={buttonVariants({ variant: 'destructive' })}
              onClick={(event) => {
                event.preventDefault()
                onLeave()
              }}
            >
              Thoát
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}
