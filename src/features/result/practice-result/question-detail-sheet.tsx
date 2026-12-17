import { X } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { Sheet, SheetClose, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { ReviewGroupCard } from '@/features/result/components/review-group-card'
import type { ReviewGroup, ReviewQuestion } from '@/features/result/result-types'
import { isVocabUiTarget } from '@/features/vocab/capture/vocab-zone'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  group: ReviewGroup | null
  items: ReviewQuestion[]
  examId?: string
}

export function QuestionDetailSheet({ open, onOpenChange, group, items, examId }: Props) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        className="w-full max-w-none gap-3 p-4 sm:p-6 lg:w-1/2"
        // The vocab save bar is portaled in from outside this React tree; Radix would read a tap on it as outside.
        onInteractOutside={(e) => {
          if (isVocabUiTarget(e.target)) e.preventDefault()
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <SheetTitle className="not-sr-only text-base font-semibold">Chi tiết câu hỏi</SheetTitle>
          <SheetClose className={buttonVariants({ variant: 'ghost', size: 'icon' })} aria-label="Đóng">
            <X className="size-5" />
          </SheetClose>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {group !== null && (
            <ReviewGroupCard group={group} items={items} registerRef={() => {}} examId={examId} />
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
