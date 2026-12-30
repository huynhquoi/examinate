import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { ReviewGroup, ReviewQuestion } from '@/features/result/result-types'
import { withFunctionRegion } from '@/lib/edge-function-region'
import { supabase } from '@/lib/supabase-client'
import type { QuestionLabel } from '../student-detail/question-label'
import { unwrapFunctionResponse } from '../unwrap-function-response'
import type { ScoreBucket } from './stats-schema'
import { callStats, sinceArg, type QuestionChoices, type StatsScope } from './use-practice-stats-filtered'

// The analytics below exist for one class only, never for "every student".
export type ClassScope = StatsScope & { classId: string }

export type ScoreTrendPoint = {
  bucket_start: string
  avg_total: number | null
  avg_listening: number | null
  avg_reading: number | null
  students: number
  attempts: number
}

export type PartMatrixCell = {
  student_id: string
  full_name: string
  part: number | null
  answered: number
  correct: number
}

export type StudentPartQuestion = {
  question_id: string
  question_no: number
  part: number
  exam_id: string
  exam_title: string
  attempts: number
  wrong: number
  label: QuestionLabel
}

export type StudentPart = {
  attempts: number
  answered: number
  correct: number
  wrong: number
  skipped: number
  wrong_questions: number
  rows: StudentPartQuestion[]
}

export type WrongStudent = {
  student_id: string
  full_name: string
  answered: number
  wrong: number
  wrong_choices: string[]
}

export type QuestionRef = { exam_id: string; exam_title: string; question_no: number; part: number }

export type QuestionDetail = {
  group: ReviewGroup
  questions: ReviewQuestion[]
  choices: QuestionChoices
  wrongStudents: WrongStudent[]
}

const MEDIA_FRESH_MS = 3_600_000

const classArgs = ({ classId, days, mode }: ClassScope) => ({
  p_class_id: classId,
  p_since: sinceArg(days),
  p_mode: mode ?? 'all',
})

export function useScoreTrend(classId: string, days: number | null, bucket: ScoreBucket) {
  return useQuery({
    queryKey: ['teacher', 'practice-stats', 'score-trend', classId, days, bucket],
    placeholderData: keepPreviousData,
    queryFn: () =>
      callStats<ScoreTrendPoint[]>('class_score_trend', {
        p_class_id: classId,
        p_bucket: bucket,
        p_since: sinceArg(days),
      }),
  })
}

export function usePartMatrix(scope: ClassScope) {
  return useQuery({
    queryKey: ['teacher', 'practice-stats', 'part-matrix', scope],
    placeholderData: keepPreviousData,
    queryFn: () => callStats<PartMatrixCell[]>('class_part_matrix', classArgs(scope)),
  })
}

export function useStudentPart(scope: ClassScope, studentId: string, part: number) {
  return useQuery({
    queryKey: ['teacher', 'practice-stats', 'student-part', scope, studentId, part],
    queryFn: () =>
      callStats<StudentPart>('class_student_part', { ...classArgs(scope), p_student_id: studentId, p_part: part }),
  })
}

export function useQuestionDetail(scope: ClassScope, question: QuestionRef) {
  return useQuery({
    queryKey: ['teacher', 'practice-stats', 'question-detail', scope, question.exam_id, question.question_no],
    // A refetch signs new media URLs, which would restart the audio while it plays.
    staleTime: MEDIA_FRESH_MS,
    // Reopening the sheet must show current numbers.
    gcTime: 0,
    queryFn: async () => {
      const detail = await unwrapFunctionResponse<QuestionDetail>(
        supabase.functions.invoke(withFunctionRegion('class-question-detail'), {
          body: {
            classId: scope.classId,
            examId: question.exam_id,
            questionNo: question.question_no,
            since: sinceArg(scope.days),
            mode: scope.mode ?? 'all',
          },
        }),
      )
      return { ...detail, questions: detail.questions.map((q) => ({ ...q, selected: null, isCorrect: null })) }
    },
  })
}
