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
