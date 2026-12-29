import { useRef, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type Props = { count: number; noun: string; onClear: () => void; children: ReactNode }

// Place it after the table, directly in the page's column; the wrapper stays mounted to take the focus back.
export function BulkActionBar({ count, noun, onClear, children }: Props) {
  const bar = useRef<HTMLDivElement>(null)
  const clear = () => {
    // This button is about to go; without this the focus would fall back to the top of the page.
    bar.current?.focus({ preventScroll: true })
    onClear()
  }
  return (
    <div
      ref={bar}
      data-focus-fallback
      tabIndex={-1}
      className="focus-visible:ring-ring/50 sticky bottom-[calc(1rem+env(safe-area-inset-bottom))] z-20 rounded-xl outline-none focus-visible:ring-2"
    >
      <div
        className={cn(
          count > 0 &&
            'border-primary-soft-border bg-primary-soft text-primary-soft-foreground flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border-[1.5px] px-4 py-2 shadow-lg max-sm:px-3',
        )}
      >
        <p role="status" className={count > 0 ? 'text-sm font-medium' : 'sr-only'}>
          {count === 0 ? `Chưa chọn ${noun} nào` : `Đã chọn ${count} ${noun}`}
        </p>
        {count > 0 && (
          <>
            <Button type="button" variant="ghost" size="sm" onClick={clear} className="max-sm:ml-auto">
              Bỏ chọn
            </Button>
            <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:gap-1.5 max-sm:[&_button]:px-2 sm:ml-auto">
              {children}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
