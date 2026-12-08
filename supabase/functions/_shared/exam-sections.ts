import type { ExamForClient } from './exam-payload.ts'

export const LISTENING_PARTS = [1, 2, 3, 4]
export const READING_PARTS = [5, 6, 7]

export function filterToParts(
  exam: ExamForClient,
  parts: number[],
): Pick<ExamForClient, 'groups' | 'questions'> {
  const allow = new Set(parts)
  return {
    groups: exam.groups.filter((g) => allow.has(g.part)),
    questions: exam.questions.filter((q) => allow.has(q.part)),
  }
}
