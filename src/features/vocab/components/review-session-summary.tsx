import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import type { ReviewTally } from '../use-flashcard-session'
import type { DueBatch } from '../vocab-types'
import { RatingTally } from './rating-tally'

type Props = {
  reviewed: number
  tally: ReviewTally
  next: DueBatch | 'checking' | 'failed'
  back: { to: string; label: string }
  onContinue: (next: DueBatch) => void
}

export function ReviewSessionSummary({ reviewed, tally, next, back, onContinue }: Props) {
  return (
    <div className="border-border bg-card space-y-5 rounded-xl border-[1.5px] p-6 text-center">
      <p className="text-lg font-bold">Đã ôn {reviewed} thẻ</p>
      <RatingTally tally={tally} />
      {next === 'failed' && <p className="text-muted-foreground text-sm">Không kiểm tra được thẻ còn lại.</p>}
      {typeof next === 'object' && next.cards.length === 0 && (
        <p className="text-muted-foreground text-sm">Hết thẻ đến hạn. Quay lại khi có thẻ mới đến hạn.</p>
      )}
      <div className="flex flex-wrap justify-center gap-2">
        {next === 'checking' && (
          <Button type="button" disabled>
            Đang kiểm tra thẻ còn lại…
          </Button>
        )}
        {typeof next === 'object' && next.cards.length > 0 && (
          <Button type="button" onClick={() => onContinue(next)}>
            Ôn tiếp ({next.totalDue})
          </Button>
        )}
        <Button asChild variant="outline">
          <Link to={back.to}>{back.label}</Link>
        </Button>
      </div>
    </div>
  )
}
