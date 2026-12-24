import { READING_PARTS } from '@/lib/toeic-constants'
import type { PracticeExamCard } from './practice-types'

const READING = new Set<number>(READING_PARTS)

type ExamParts = Pick<PracticeExamCard, 'parts' | 'hasListening'>

export const examHasReading = (exam: ExamParts): boolean => exam.parts.some((p) => READING.has(p))

export const canStartFullTest = (exam: ExamParts): boolean => exam.hasListening && examHasReading(exam)
