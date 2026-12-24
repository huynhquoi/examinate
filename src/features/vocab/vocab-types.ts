export type VocabSourceKind = 'practice' | 'dictation' | 'manual'

export type VocabStatus = 'due' | 'learning' | 'remembered'
export type VocabSort = 'due' | 'recent' | 'az'

export type VocabCard = {
  id: string
  word: string
  meaning: string | null
  contextSentence: string | null
  deckId: string | null
  sourceKind: VocabSourceKind
  examId: string | null
  examTitle: string | null
  examHidden: boolean
  groupId: string | null
  questionId: string | null
  dueAt: string
  state: number
  reps: number
  scheduledDays: number
  difficulty: number
  status: VocabStatus
  createdAt: string
}

export type VocabCardPage = {
  cards: VocabCard[]
  page: number
  pageSize: number
  total: number
}

export type VocabCounts = { cardCount: number; dueCount: number }

export type VocabDeck = VocabCounts & { id: string; name: string; createdAt: string }

export type VocabDeckSummary = {
  decks: VocabDeck[]
  uncategorized: VocabCounts
  total: VocabCounts
}

// 'all', 'uncategorized', or a deck id.
export type VocabDeckFilter = string

export const DECK_ALL = 'all'
export const DECK_UNCATEGORIZED = 'uncategorized'

export type VocabSource =
  | { kind: 'practice'; examId: string; groupId: string; questionId: string | null }
  | { kind: 'dictation'; examId: string; groupId: string }
  | { kind: 'manual' }

export type VocabCardFields = {
  word: string
  meaning: string
  contextSentence: string
  deckId: string | null
}

export type ReviewRating = 1 | 2 | 3 | 4

export type DueCard = {
  id: string
  word: string
  meaning: string | null
  contextSentence: string | null
  deckId: string | null
  state: number
  reps: number
  previews: { rating: ReviewRating; intervalSeconds: number }[]
}

export type DueBatch = { cards: DueCard[]; totalDue: number; deckName: string | null }

export type VocabExamCount = { examId: string; count: number }

export type VocabListParams = {
  deck: VocabDeckFilter
  q: string
  examId: string | null
  status: VocabStatus | null
  sort: VocabSort
  page: number
}

export type VocabStats = {
  total: number
  due: number
  learning: number
  remembered: number
  reviewsPerDay: { day: string; count: number }[]
}
