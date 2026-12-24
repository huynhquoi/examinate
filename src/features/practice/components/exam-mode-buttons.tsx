import { BarChart3, Play, RefreshCw, Trophy } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'
import type { CardAction } from '../exam-card-progress'
import type { ModeTab } from './exam-mode-dialog'

type Props = {
  examId: string
  action: CardAction
  onOpenMode: (tab: ModeTab) => void
}

const BASE =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border-[1.5px] px-2 py-2 text-center text-[13px] leading-tight font-semibold whitespace-nowrap transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50'
const GREEN = 'border-success-soft-foreground text-success-soft-foreground hover:bg-success-soft active:bg-success-soft-border/40'
const ORANGE = 'border-primary text-primary hover:bg-primary-soft active:bg-primary-soft-border/60'
const FILLED = 'border-primary bg-primary text-primary-foreground hover:opacity-90 active:border-primary-pressed active:bg-primary-pressed'

export function ExamModeButtons({ examId, action, onOpenMode }: Props) {
  const secondary =
    action.kind === 'done' ? (
      <Link to={action.resultHref} className={cn(BASE, GREEN)}>
        <BarChart3 aria-hidden className="size-4" />
        Xem kết quả
      </Link>
    ) : (
      <button type="button" className={cn(BASE, GREEN)} onClick={() => onOpenMode('test')}>
        <Trophy aria-hidden className="size-4" />
        Thi thử
      </button>
    )

  // Narrow cards (phones) stack the two buttons full width instead of wrapping their labels.
  return (
    <div className="@container mt-auto">
      <div className="grid grid-cols-1 gap-2 @[20.5rem]:grid-cols-2">
        {secondary}
        {action.kind === 'resume' && (
          <Link to={`/practice/${examId}/study?parts=${action.parts.join(',')}`} className={cn(BASE, FILLED)}>
            <Play aria-hidden className="size-4" />
            Tiếp tục luyện tập
          </Link>
        )}
        {action.kind === 'done' && (
          <button type="button" className={cn(BASE, ORANGE)} onClick={() => onOpenMode(action.redoTab)}>
            <RefreshCw aria-hidden className="size-4" />
            Luyện lại
          </button>
        )}
        {action.kind === 'start' && (
          <button type="button" className={cn(BASE, ORANGE)} onClick={() => onOpenMode('study')}>
            <Play aria-hidden className="size-4" />
            Bắt đầu luyện tập
          </button>
        )}
      </div>
    </div>
  )
}
