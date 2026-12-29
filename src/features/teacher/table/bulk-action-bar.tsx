import { useRef, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type Props = { count: number; noun: string; onClear: () => void; children: ReactNode }

// Always mounted: the table keeps its place when the first row is ticked, and the count is announced.
export function BulkActionBar({ count, noun, onClear, children }: Props) {
  const bar = useRef<HTMLDivElement>(null)
  // No transition while hiding: a button that fades out still takes the returned focus, then drops it.
  const hidden = count === 0 && 'invisible transition-none max-sm:hidden [&_button]:transition-none'
  const clear = () => {
    // This button is about to hide; without this the focus would fall back to the top of the page.
    bar.current?.focus()
    onClear()
  }
  return (
    <div
      ref={bar}
      data-focus-fallback
      tabIndex={-1}
      className={cn(
        'border-border flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border-[1.5px] px-4 py-2 outline-none focus-visible:ring-2 focus-visible:ring-ring/50 max-sm:px-3',
        count === 0 ? 'text-muted-foreground' : 'bg-primary-soft text-primary-soft-foreground',
      )}
    >
      <p role="status" className="text-sm font-medium">
        {count === 0 ? `Chưa chọn ${noun} nào` : `Đã chọn ${count} ${noun}`}
      </p>
      <Button type="button" variant="ghost" size="sm" onClick={clear} className={cn('max-sm:ml-auto', hidden)}>
        Bỏ chọn
      </Button>
      <div className={cn('flex flex-wrap gap-2 max-sm:w-full max-sm:gap-1.5 max-sm:[&_button]:px-2 sm:ml-auto', hidden)}>{children}</div>
    </div>
  )
}
