import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type Props = { count: number; noun: string; onClear: () => void; children: ReactNode }

// Always mounted: the table keeps its place when the first row is ticked, and the count is announced.
export function BulkActionBar({ count, noun, onClear, children }: Props) {
  return (
    <div
      className={cn(
        'border-border flex flex-wrap items-center gap-3 rounded-xl border-[1.5px] px-4 py-2',
        count === 0 ? 'text-muted-foreground' : 'bg-primary-soft text-primary-soft-foreground',
      )}
    >
      <p role="status" className="text-sm font-medium">
        {count === 0 ? `Chưa chọn ${noun} nào` : `Đã chọn ${count} ${noun}`}
      </p>
      <div className={cn('ml-auto flex flex-wrap gap-2', count === 0 && 'invisible max-sm:hidden')}>
        {children}
        <Button type="button" variant="ghost" size="sm" onClick={onClear}>
          Bỏ chọn
        </Button>
      </div>
    </div>
  )
}
