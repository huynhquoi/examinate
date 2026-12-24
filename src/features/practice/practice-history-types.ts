export type PracticeAttemptRow = {
  attempt_id: string
  exam_id: string
  exam_title: string
  scope: 'full' | 'part'
  parts: number[] | null
  started_at: string
  submitted_at: string | null
  raw_correct: number | null
  raw_total: number | null
  total_score: number | null
  duration_seconds?: number | null
}

export type ExamPartStat = { part: number; correct: number; total: number }

export type ExamPartStats = { submittedAttempts: number; parts: ExamPartStat[] }

export type StudySessionRow = {
  session_id: string
  exam_id: string
  exam_title: string
  parts: number[]
  total_count: number
  done_count: number
  correct_count: number
  created_at: string
  last_activity_at: string
  closed_at: string | null
}
