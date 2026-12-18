import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { REVIEW_RATINGS } from '../review-ratings'
import type { ReviewTally } from '../use-vocab-review-session'
import type { DueBatch } from '../vocab-types'

type Props = {
  reviewed: number
  tally: ReviewTally
  next: DueBatch | 'checking' | 'failed'
  onContinue: (next: DueBatch) => void
}

export function ReviewSessionSummary({ reviewed, tally, next, onContinue }: Props) {
  return (
    <div className="border-border bg-card space-y-5 rounded-xl border-[1.5px] p-6 text-center">
      <p className="text-lg font-bold">Đã ôn {reviewed} thẻ</p>
      <dl className="grid grid-cols-4 gap-2">
        {REVIEW_RATINGS.map(({ rating, label, tone }) => (
          <div key={rating} className={`rounded-lg border-[1.5px] px-1 py-2 ${tone}`}>
            <dt className="text-xs font-medium">{label}</dt>
            <dd className="text-xl font-bold tabular-nums">{tally[rating]}</dd>
          </div>
        ))}
      </dl>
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
          <Link to="/vocab">Về sổ từ</Link>
        </Button>
      </div>
    </div>
  )
}
