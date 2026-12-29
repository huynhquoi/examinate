import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { RatingTally } from '@/features/vocab/components/rating-tally'
import type { ReviewTally } from '@/features/vocab/use-flashcard-session'
import type { LearnBatch } from '../use-book-learn-session'

type Props = {
  learned: number
  tally: ReviewTally
  next: LearnBatch | 'checking' | 'failed'
  filtered: boolean
  bookPath: string
  reviewPath: string
  onContinue: (next: LearnBatch) => void
}

export function LearnSessionSummary({ learned, tally, next, filtered, bookPath, reviewPath, onContinue }: Props) {
  const ready = typeof next === 'object' ? next : null
  return (
    <div className="border-border bg-card space-y-5 rounded-xl border-[1.5px] p-6 text-center">
      <p className="text-lg font-bold">Đã học {learned} từ</p>
      <RatingTally tally={tally} />
      {next === 'failed' && <p className="text-muted-foreground text-sm">Không kiểm tra được số từ còn lại.</p>}
      {ready !== null && ready.totalNew === 0 && (
        <p className="text-muted-foreground text-sm">
          {filtered ? 'Hết từ mới khớp bộ lọc.' : 'Bạn đã học hết sổ này.'}
        </p>
      )}
      {ready !== null && ready.dueCount > 0 && (
        <p className="text-sm">
          <Link to={reviewPath} className="text-primary font-medium underline-offset-4 hover:underline">
            {ready.dueCount} từ trong sổ đang đến hạn ôn
          </Link>
        </p>
      )}
      <div className="flex flex-wrap justify-center gap-2">
        {next === 'checking' && (
          <Button type="button" disabled>
            Đang kiểm tra từ còn lại…
          </Button>
        )}
        {ready !== null && ready.cards.length > 0 && (
          <Button type="button" onClick={() => onContinue(ready)}>
            Học tiếp {ready.cards.length} từ
          </Button>
        )}
        <Button asChild variant="outline">
          <Link to={bookPath}>Về sổ</Link>
        </Button>
      </div>
    </div>
  )
}
