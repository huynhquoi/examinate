import type { ReviewGroup, ReviewQuestion } from '@/features/result/result-types'
import type { PracticeAttemptRow, StudySessionRow } from './practice-history-types'

export type { PracticeAttemptRow }

export type PracticeTag = {
  id: string
  name: string
  // Optional: an older function deploy omits it, which only hides the count on the chip.
  examCount?: number
}

export type PracticeExamCard = {
  id: string
  title: string
  tags: PracticeTag[]
  parts: number[]
  hasListening: boolean
  questionCount: number
}

export type PracticeHub = {
  studentName: string
  tags: PracticeTag[]
  exams: PracticeExamCard[]
  page: number
  pageSize: number
  total: number
  // Unfiltered count/ids of visible exams; absent on an older function deploy.
  totalAll?: number
  visibleExamIds?: string[]
}

export type PracticeQuestion = {
  id: string
  group_id: string
  part: number
  question_no: number
  question_text: string | null
  option_a: string | null
  option_b: string | null
  option_c: string | null
  option_d: string | null
}

export type PracticeGroup = {
  id: string
  part: number
  order_index: number
  image_path: string | null
  passages: string[]
  audio_duration_seconds: number | null
}

export type PracticeAudioSegment = {
  groupId: string
  part: number
  orderIndex: number
  path: string
  durationSeconds: number
}

export type PracticeSession = {
  practiceAttemptId: string
  exam: { id: string; title: string; duration_listening: number; duration_reading: number }
  groups: PracticeGroup[]
  questions: PracticeQuestion[]
  audioSegments: PracticeAudioSegment[]
  timeLimitSeconds: number | null
  startedAt: string
  elapsedSeconds: number
}

export type PracticeScore = {
  rawCorrect: number | null
  rawTotal: number | null
  scaledListening: number | null
  scaledReading: number | null
  total: number | null
}

export type PracticeResult = {
  // Optional: an older function deploy omits it, which only disables word capture on that screen.
  examId?: string
  scope: 'full' | 'part'
  parts: number[] | null
  score: PracticeScore
  submittedAt: string | null
  durationSeconds: number | null
  startedAt: string
  groups: ReviewGroup[]
  questions: ReviewQuestion[]
}

export type PracticeHistoryList = {
  attempts: PracticeAttemptRow[]
  studySessions: StudySessionRow[]
}
