import type { ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import type { SessionPhase } from '../use-flashcard-session'

type Props = {
  title: string
  phase: SessionPhase<unknown, unknown>
  back: { to: string; label: string }
  onRetry: () => void
  children: ReactNode
}

// Title, progress, loading and error states shared by the review and the learn screens.
export function FlashcardSessionFrame({ title, phase, back, onRetry, children }: Props) {
  return (
    <div className="mx-auto w-full max-w-xl space-y-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="min-w-0 truncate text-xl font-bold">{title}</h2>
        {phase.kind === 'card' && (
          <span className="text-muted-foreground shrink-0 text-sm tabular-nums">
            {phase.position}/{phase.batchSize}
          </span>
        )}
      </div>

      {phase.kind === 'loading' && (
        <div className="flex justify-center p-10">
          <Loader2 className="text-muted-foreground size-6 animate-spin" />
        </div>
      )}

      {phase.kind === 'error' && (
        <div className="space-y-3">
          <p role="alert" className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
            {phase.message}
          </p>
          <div className="flex gap-2">
            {!phase.bookGone && (
              <Button type="button" variant="outline" onClick={onRetry}>
                Thử lại
              </Button>
            )}
            <Button asChild variant="ghost">
              <Link to={phase.bookGone ? '/vocab/books' : back.to}>
                {phase.bookGone ? 'Xem các sổ khác' : back.label}
              </Link>
            </Button>
          </div>
        </div>
      )}

      {children}
    </div>
  )
}
