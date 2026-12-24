import type { PracticeExamCard, PracticeTag } from '../practice/practice-types'

export type HomeShelf = {
  tag: PracticeTag | null
  total: number
  exams: PracticeExamCard[]
}

export type PeriodKey = 'today' | 'd7' | 'd30' | 'all'

export type PeriodStats = {
  seconds: number
  reading: number
  listening: number
  vocabReviews: number
  dictationGroups: number
}

export type GoalsToday = { reading: number; listening: number; vocab: number; dictation: number }

export type HomeProgress = {
  periods: Record<PeriodKey, PeriodStats>
  goalsToday: GoalsToday
  streak: { current: number; longest: number }
}
