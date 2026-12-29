import { useCallback } from 'react'
import { useFlashcardSession } from '@/features/vocab/use-flashcard-session'
import type { ReviewRating } from '@/features/vocab/vocab-types'
import { readBookFilter } from './book-filter-params'
import { vocabBookLearn, vocabBookList, vocabBookNew } from './vocab-books-api'
import type { NewBookWord } from './vocab-books-types'

export type LearnBatch = { cards: NewBookWord[]; totalNew: number; bookName: string; dueCount: number }

const grade = (word: NewBookWord, rating: ReviewRating) => vocabBookLearn(word.id, rating)

// Mount with a key per book and filter.
export function useBookLearnSession(bookId: string, query: string) {
  const loadBatch = useCallback(async (): Promise<LearnBatch> => {
    const [batch, books] = await Promise.all([
      vocabBookNew(bookId, readBookFilter(new URLSearchParams(query))),
      // The due count is only a hint on the summary; failing to read it must not block learning.
      vocabBookList().catch(() => []),
    ])
    const dueCount = books.find((b) => b.id === bookId)?.dueCount ?? 0
    return { cards: batch.words, totalNew: batch.totalNew, bookName: batch.bookName, dueCount }
  }, [bookId, query])
  return useFlashcardSession<NewBookWord, LearnBatch>(loadBatch, grade)
}
