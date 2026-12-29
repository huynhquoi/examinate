import type { RatingPreview, VocabWordDetail } from '@/features/vocab/vocab-types'

export type VocabBook = { id: string; name: string; wordCount: number; learnedCount: number; dueCount: number }

export type BookWordStatus = 'due' | 'learned' | 'new'

export type BookWord = {
  id: string
  word: string
  pos: string | null
  level: string | null
  ipaUs: string | null
  meaning: string
  testsCount: number | null
  part: number | null
  deckId: string | null
  status: BookWordStatus
}

// Which filters the book has data for; the others stay hidden.
export type BookFacets = { level: boolean; part: boolean; tests: boolean }

export type BookWordPage = {
  bookName: string
  facets: BookFacets
  words: BookWord[]
  page: number
  pageSize: number
  total: number
}

export type NewBookWord = {
  id: string
  word: string
  deckId: string | null
  detail: VocabWordDetail
  previews: RatingPreview[]
}

export type NewWordBatch = { bookName: string; words: NewBookWord[]; totalNew: number }

export type BookFilter = { levels: string[]; part: number | null; minTests: number | null; q: string }
