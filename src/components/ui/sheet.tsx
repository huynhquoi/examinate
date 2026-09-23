/**
 * Khuôn shadcn Sheet trên `Dialog` của gói `radix-ui` — drawer mobile dùng CHUNG cho
 * `TeacherShell`/`PracticeShell` (phase 03, `app-shell-layout.tsx`).
 *
 * `SheetTitle` LUÔN ẩn trực quan (`sr-only`) — drawer chỉ có nav + khối tài khoản,
 * không cần tiêu đề hiện trên màn hình, nhưng Radix Dialog đòi một tên truy cập được
 * cho `role="dialog"` (cảnh báo console nếu thiếu).
 *
 * GOTCHA (CLAUDE.md/plan phase 03): `components/ui/button.tsx` KHÔNG `forwardRef` —
 * tuyệt đối không bọc `<SheetTrigger asChild><Button/></SheetTrigger>`. Dùng
 * `buttonVariants()` thẳng lên `SheetTrigger` (xem `app-shell-header.tsx`).
 */
import * as React from 'react'
import { Dialog } from 'radix-ui'
import { cn } from '@/lib/utils'

function Sheet(props: React.ComponentProps<typeof Dialog.Root>) {
  return <Dialog.Root data-slot="sheet" {...props} />
}

function SheetTrigger(props: React.ComponentProps<typeof Dialog.Trigger>) {
  return <Dialog.Trigger data-slot="sheet-trigger" {...props} />
}

function SheetTitle({ className, ...props }: React.ComponentProps<typeof Dialog.Title>) {
  return <Dialog.Title data-slot="sheet-title" className={cn('sr-only', className)} {...props} />
}

function SheetContent({
  className,
  children,
  ...props
}: React.ComponentProps<typeof Dialog.Content>) {
  return (
    <Dialog.Portal>
      <Dialog.Overlay
        data-slot="sheet-overlay"
        className="fixed inset-0 z-50 bg-black/50 data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0"
      />
      <Dialog.Content
        data-slot="sheet-content"
        // `aria-describedby={undefined}` cưỡng chế tắt cảnh báo "Missing Description"
        // của Radix — drawer này không cần mô tả, chỉ nav + tài khoản.
        aria-describedby={undefined}
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex h-full w-[260px] flex-col border-r border-border bg-background p-2 outline-none',
          'data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left data-[state=closed]:duration-200 data-[state=open]:duration-200',
          className,
        )}
        {...props}
      >
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  )
}

export { Sheet, SheetTrigger, SheetContent, SheetTitle }
