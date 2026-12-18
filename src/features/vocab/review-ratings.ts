import type { ReviewRating } from './vocab-types'

export const REVIEW_RATINGS: { rating: ReviewRating; label: string; tone: string }[] = [
  { rating: 1, label: 'Quên', tone: 'border-destructive/30 bg-destructive/10 text-destructive' },
  {
    rating: 2,
    label: 'Khó',
    tone: 'border-amber-300 bg-amber-100 text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-300',
  },
  { rating: 3, label: 'Được', tone: 'border-success-soft-border bg-success-soft text-success-soft-foreground' },
  { rating: 4, label: 'Dễ', tone: 'border-primary-soft-border bg-primary-soft text-primary-soft-foreground' },
]
