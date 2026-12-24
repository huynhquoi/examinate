import type { AnswerMap } from '@/features/exam/answer-storage'
import type { ClientQuestion } from '@/features/exam/exam-types'
import type { ReviewGroup, ReviewQuestion } from '@/features/result/result-types'
import type { StudyCheckResult, StudyGroup } from './practice-study-types'

export const orderGroups = (groups: StudyGroup[]): StudyGroup[] =>
  [...groups].sort((a, b) => a.part - b.part || a.order_index - b.order_index)

export const questionsOfGroup = (questions: ClientQuestion[], groupId: string): ClientQuestion[] =>
  questions.filter((q) => q.group_id === groupId).sort((a, b) => a.question_no - b.question_no)

// "Kiểm tra" needs every question of the group answered (a single-question group needs one pick).
export const canCheck = (questions: ClientQuestion[], answers: AnswerMap): boolean =>
  questions.length > 0 && questions.every((q) => answers[q.id] !== undefined)

// Skipping saves nothing, so the group simply stays "remaining" for the next start.
export const nextIndex = (index: number, count: number): number => Math.min(index + 1, count)

export const isFinished = (index: number, count: number): boolean => index >= count

export const progressPercent = (done: number, total: number): number =>
  total <= 0 ? 0 : Math.min(100, Math.round((done / total) * 100))

// The audio player lives outside the review card, so the card gets no audio path (no second player).
export function toReviewGroup(group: StudyGroup, transcript: string | null): ReviewGroup {
  return {
    id: group.id,
    part: group.part,
    order_index: group.order_index,
    image_path: group.image_path,
    passages: group.passages,
    transcript,
    audio_path: null,
    audio_duration_seconds: null,
  }
}

export function toReviewQuestions(questions: ClientQuestion[], result: StudyCheckResult): ReviewQuestion[] {
  const byId = new Map(result.questions.map((r) => [r.id, r]))
  return questions.flatMap((q) => {
    const r = byId.get(q.id)
    if (!r) return []
    return [{ ...q, correct_answer: r.correct_answer, explanation: r.explanation, selected: r.selected, isCorrect: r.is_correct }]
  })
}
