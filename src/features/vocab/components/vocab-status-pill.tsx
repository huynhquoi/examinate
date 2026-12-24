import { BookOpen, CheckCircle2, RefreshCw, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { STATUS_LABEL } from '../vocab-format'
import type { VocabStatus } from '../vocab-types'

const STATUS_STYLE: Record<VocabStatus, { icon: LucideIcon; tone: string }> = {
  due: { icon: RefreshCw, tone: 'bg-primary-soft text-primary-soft-foreground' },
  learning: { icon: BookOpen, tone: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300' },
  remembered: { icon: CheckCircle2, tone: 'bg-success-soft text-success-soft-foreground' },
}

export function VocabStatusPill({ status }: { status: VocabStatus }) {
  const { icon: Icon, tone } = STATUS_STYLE[status]
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap', tone)}>
      <Icon className="size-3.5" aria-hidden />
      {STATUS_LABEL[status]}
    </span>
  )
}
