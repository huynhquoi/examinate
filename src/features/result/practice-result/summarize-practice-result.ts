import type { ReviewQuestion } from '../result-types'

export type PracticeQuestionStatus = 'correct' | 'wrong' | 'skipped'

export type PartResultSummary = {
  part: number
  correct: number
  wrong: number
  skipped: number
  questionNos: number[]
}

export type PracticeResultSummary = {
  correct: number
  wrong: number
  skipped: number
  total: number
  accuracy: number
  byPart: PartResultSummary[]
}

export function classifyPracticeQuestion(q: ReviewQuestion): PracticeQuestionStatus {
  if (q.selected === null) return 'skipped'
  return q.isCorrect === true ? 'correct' : 'wrong'
}

export function summarizePracticeResult(questions: ReviewQuestion[]): PracticeResultSummary {
  const parts = [...new Set(questions.map((q) => q.part))].sort((a, b) => a - b)

  const byPart: PartResultSummary[] = parts.map((part) => {
    const rows = questions.filter((q) => q.part === part)
    let correct = 0
    let wrong = 0
    let skipped = 0
    for (const q of rows) {
      const status = classifyPracticeQuestion(q)
      if (status === 'correct') correct++
      else if (status === 'wrong') wrong++
      else skipped++
    }
    return {
      part,
      correct,
      wrong,
      skipped,
      questionNos: rows.map((q) => q.question_no).sort((a, b) => a - b),
    }
  })

  const correct = byPart.reduce((sum, p) => sum + p.correct, 0)
  const wrong = byPart.reduce((sum, p) => sum + p.wrong, 0)
  const skipped = byPart.reduce((sum, p) => sum + p.skipped, 0)
  const total = questions.length

  return {
    correct,
    wrong,
    skipped,
    total,
    accuracy: total > 0 ? Math.round((correct / total) * 100) : 0,
    byPart,
  }
}
