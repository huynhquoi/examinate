import { formatReviewInterval } from '../format-review-interval'
import { REVIEW_RATINGS } from '../review-ratings'
import type { DueCard, ReviewRating } from '../vocab-types'

type Props = {
  previews: DueCard['previews']
  disabled: boolean
  onRate: (rating: ReviewRating) => void
}

export function ReviewRatingButtons({ previews, disabled, onRate }: Props) {
  return (
    <div role="group" aria-label="Bạn nhớ từ này thế nào?" className="grid grid-cols-4 gap-2">
      {REVIEW_RATINGS.map(({ rating, label, tone }) => {
        const seconds = previews.find((p) => p.rating === rating)?.intervalSeconds
        const interval = seconds === undefined ? null : formatReviewInterval(seconds)
        return (
          <button
            key={rating}
            type="button"
            disabled={disabled}
            onClick={() => onRate(rating)}
            aria-label={interval ? `${label}, ôn lại sau ${interval}` : label}
            className={`flex flex-col items-center gap-0.5 rounded-lg border-[1.5px] px-1 py-2.5 font-semibold transition-[filter] hover:brightness-95 disabled:opacity-60 ${tone}`}
          >
            <span>{label}</span>
            {interval && <span className="text-xs font-medium opacity-80">{interval}</span>}
            <kbd className="hidden text-[10px] font-medium opacity-60 pointer-fine:inline">{rating}</kbd>
          </button>
        )
      })}
    </div>
  )
}
