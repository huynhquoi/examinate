import type { AnswerMap } from '@/features/exam/answer-storage'
import type { ClientGroup, ClientQuestion } from '@/features/exam/exam-types'

export type StudyGroup = ClientGroup & {
  audio_path: string | null
  audio_duration_seconds: number | null
}

export type StudySessionInfo = { id: string; parts: number[]; totalCount: number; doneCount: number }

export type StudyStart = {
  session: StudySessionInfo | null
  allDone: boolean
  groups: StudyGroup[]
  questions: ClientQuestion[]
}

export type StudyCheckQuestion = {
  id: string
  selected: string
  is_correct: boolean
  correct_answer: string
  explanation: string | null
}

export type StudyTally = { done: number; total: number; correct: number }

export type StudyCheckResult = {
  questions: StudyCheckQuestion[]
  transcript: string | null
  session: StudyTally
}

export type StudyProgressPart = { part: number; done: number; total: number }

export type StudyCheckInput = {
  sessionId: string
  groupId: string
  answers: AnswerMap
  elapsedSeconds: number
}

export type StudyLoadError = { kind: 'closed' | 'identity' | 'generic'; message: string }
