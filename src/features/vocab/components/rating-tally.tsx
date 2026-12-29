import { REVIEW_RATINGS } from '../review-ratings'
import type { ReviewTally } from '../use-flashcard-session'

export function RatingTally({ tally }: { tally: ReviewTally }) {
  return (
    <dl className="grid grid-cols-4 gap-2">
      {REVIEW_RATINGS.map(({ rating, label, tone }) => (
        <div key={rating} className={`rounded-lg border-[1.5px] px-1 py-2 ${tone}`}>
          <dt className="text-xs font-medium">{label}</dt>
          <dd className="text-xl font-bold tabular-nums">{tally[rating]}</dd>
        </div>
      ))}
    </dl>
  )
}
