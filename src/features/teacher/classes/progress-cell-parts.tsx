import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import type { ClassProgressRow } from '../use-classes'
import { activityBadge } from './class-activity'

export function LatestScore({ row }: { row: ClassProgressRow }) {
  if (row.latest_total === null) return '—'
  const change = row.previous_total === null ? null : row.latest_total - row.previous_total
  return (
    <>
      {row.latest_total}
      <p
        className={cn(
          'text-muted-foreground text-xs',
          change !== null && change > 0 && 'text-success-soft-foreground',
          change !== null && change < 0 && 'text-destructive',
        )}
      >
        <span className="sr-only">Thay đổi so với lần trước: </span>
        {change === null ? '—' : change > 0 ? `+${change}` : change < 0 ? `−${-change}` : '0'}
      </p>
    </>
  )
}

export function ActivityStatus({ row }: { row: ClassProgressRow }) {
  const { label, variant } = activityBadge(row.last_activity_at)
  return <Badge variant={variant}>{label}</Badge>
}
