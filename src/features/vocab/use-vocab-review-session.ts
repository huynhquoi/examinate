import { useCallback } from 'react'
import { useFlashcardSession } from './use-flashcard-session'
import { vocabDue, vocabReview } from './vocab-api'
import type { DueBatch, DueCard, ReviewRating, VocabDeckFilter } from './vocab-types'

const grade = (card: DueCard, rating: ReviewRating) => vocabReview(card.id, rating, card.reps)

// Mount with a key per source: one hook instance serves exactly one deck filter or one book.
export function useVocabReviewSession(deck: VocabDeckFilter, bookId: string | null) {
  const loadBatch = useCallback(() => vocabDue(deck, bookId), [deck, bookId])
  return useFlashcardSession<DueCard, DueBatch>(loadBatch, grade)
}
