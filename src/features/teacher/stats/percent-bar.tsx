import { cn } from '@/lib/utils'

export function PercentBar({ percent, warn = false }: { percent: number; warn?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <div aria-hidden className="bg-muted h-1.5 w-24 overflow-hidden rounded-full">
        <div className={cn('h-full rounded-full', warn ? 'bg-destructive' : 'bg-primary')} style={{ width: `${percent}%` }} />
      </div>
      <span className="text-sm tabular-nums">{percent}%</span>
    </div>
  )
}
