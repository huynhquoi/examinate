import { LISTENING_PARTS, PART_SPEC, READING_PARTS, isPartNumber } from '@/lib/toeic-constants'
import type { PracticeExamCard } from './practice-types'

const READING = new Set<number>(READING_PARTS)

type ExamParts = Pick<PracticeExamCard, 'parts' | 'hasListening'>

export const examHasReading = (exam: ExamParts): boolean => exam.parts.some((p) => READING.has(p))

export const canStartFullTest = (exam: ExamParts): boolean => exam.hasListening && examHasReading(exam)

const LISTENING = new Set<number>(LISTENING_PARTS)

// Listening parts are only selectable when the exam actually has audio.
export const selectableParts = (exam: ExamParts): number[] =>
  exam.parts.filter((p) => (LISTENING.has(p) ? exam.hasListening : true))

export function countQuestions(parts: Iterable<number>): number {
  let sum = 0
  for (const p of parts) if (isPartNumber(p)) sum += PART_SPEC[p].count
  return sum
}
