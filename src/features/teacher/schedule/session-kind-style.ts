import { ArrowRightLeft, Ban, Check, Clock, Plus, type LucideIcon } from 'lucide-react'
import type { SessionKind } from './schedule-month'

export const KIND_STYLE: Record<SessionKind, { icon: LucideIcon; chip: string; dot: string }> = {
  upcoming: { icon: Clock, chip: 'bg-primary-soft text-primary-soft-foreground', dot: 'bg-primary-soft-foreground' },
  past: { icon: Check, chip: 'bg-muted text-foreground', dot: 'bg-muted-foreground' },
  moved: { icon: ArrowRightLeft, chip: 'bg-accent-pink-soft text-accent-pink-soft-foreground', dot: 'bg-accent-pink' },
  added: { icon: Plus, chip: 'bg-success-soft text-success-soft-foreground', dot: 'bg-success-soft-foreground' },
  cancelled: { icon: Ban, chip: 'border border-destructive/50 text-destructive', dot: 'border border-destructive' },
}
