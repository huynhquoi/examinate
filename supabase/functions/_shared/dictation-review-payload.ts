import { normalizeAnswer } from '../../../src/lib/dictation/blank-transcript.ts'
import { parseMarkedText } from '../../../src/lib/dictation/marked-text.ts'

export type DictationAttemptRow = {
  id: string
  marked_text: string
  answers: unknown
  blanks_total: number
  correct_count: number
  duration_seconds: number
  submitted_at: string
}

export type DictationReviewPayload = {
  attemptId: string
  markedText: string
  answers: string[]
  correct: boolean[]
  correctCount: number
  blanksTotal: number
  durationSeconds: number
  submittedAt: string
}

export function buildDictationReviewPayload(row: DictationAttemptRow): DictationReviewPayload {
  const blanks = parseMarkedText(row.marked_text).filter(
    (t): t is Extract<typeof t, { kind: 'blank' }> => t.kind === 'blank',
  )
  const answers = Array.isArray(row.answers)
    ? row.answers.map((a) => (typeof a === 'string' ? a : String(a)))
    : []
  const correct = blanks.map((b, i) => normalizeAnswer(answers[i] ?? '') === normalizeAnswer(b.word))

  return {
    attemptId: row.id,
    markedText: row.marked_text,
    answers,
    correct,
    correctCount: correct.filter(Boolean).length,
    blanksTotal: row.blanks_total,
    durationSeconds: row.duration_seconds,
    submittedAt: row.submitted_at,
  }
}
