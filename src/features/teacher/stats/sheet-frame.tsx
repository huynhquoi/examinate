import type { ReactNode } from 'react'
import { X } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { Sheet, SheetClose, SheetContent, SheetTitle } from '@/components/ui/sheet'

type Props = { title: string; subtitle: string; onClose: () => void; children: ReactNode }

export function SheetFrame({ title, subtitle, onClose, children }: Props) {
  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full max-w-none gap-3 p-4 sm:p-6 lg:w-1/2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <SheetTitle className="not-sr-only text-base font-semibold">{title}</SheetTitle>
            <p className="text-muted-foreground text-sm">{subtitle}</p>
          </div>
          <SheetClose className={buttonVariants({ variant: 'ghost', size: 'icon' })} aria-label="Đóng">
            <X className="size-5" />
          </SheetClose>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto">{children}</div>
      </SheetContent>
    </Sheet>
  )
}
