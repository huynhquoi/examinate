export type DictationGroup = {
  id: string
  part: number
  orderIndex: number
  markedText: string
  blankSource: 'teacher' | 'auto'
  imagePath: string | null
  audioPath: string | null
  audioDurationSeconds: number | null
}

export type DictationResult = {
  attemptId: string
  markedText: string
  answers: string[]
  correct: boolean[]
  correctCount: number
  blanksTotal: number
  durationSeconds: number
  submittedAt: string
}

export type DictationAttemptRow = {
  id: string
  examId: string
  examTitle: string
  part: number
  orderIndex: number
  correctCount: number
  blanksTotal: number
  durationSeconds: number
  submittedAt: string
}

export type DictationHistoryList = {
  attempts: DictationAttemptRow[]
  page: number
  pageSize: number
  total: number
}

export type DictationAttemptDetail = DictationResult & {
  examTitle: string
  audioPath: string | null
  imagePath?: string | null
  examId?: string
  groupId?: string
}

export type DictationSegment = {
  groupId: string
  examId: string
  examTitle: string
  part: number
  seq: number
  audioDurationSeconds: number | null
  attempts: number
  best: { correct: number; total: number } | null
}

export type DictationSegmentsPage = {
  segments: DictationSegment[]
  page: number
  pageSize: number
  total: number
}
