import { useEffect, type ReactNode } from 'react'
import type { RatingPreview, ReviewRating } from '../vocab-types'
import { Flashcard, type FlashcardFace } from './flashcard'
import { ReviewRatingButtons } from './review-rating-buttons'

// Typing fields and an open dialog or menu own every key; a focused button or link only owns Space.
const within = (target: EventTarget | null, selector: string) =>
  target instanceof HTMLElement && (target.isContentEditable || target.closest(selector) !== null)

type Props = {
  card: FlashcardFace & { previews: RatingPreview[] }
  flipped: boolean
  sending: boolean
  error: string | null
  onFlip: () => void
  onRate: (rating: ReviewRating) => void
  backExtra?: ReactNode
}

export function FlashcardGrader({ card, flipped, sending, error, onFlip, onRate, backExtra }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (within(e.target, 'input, textarea, select, [role="dialog"], [role="menu"]')) return
      if (e.key === ' ' && !within(e.target, 'button, a, [role="button"]')) {
        e.preventDefault()
        onFlip()
      } else if (flipped && /^[1-4]$/.test(e.key)) {
        e.preventDefault()
        onRate(Number(e.key) as ReviewRating)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [flipped, onFlip, onRate])

  return (
    <>
      <Flashcard card={card} flipped={flipped} onFlip={onFlip} backExtra={backExtra} />
      {flipped && <ReviewRatingButtons previews={card.previews} disabled={sending} onRate={onRate} />}
      {error && (
        <p role="alert" className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
          {error}
        </p>
      )}
    </>
  )
}
