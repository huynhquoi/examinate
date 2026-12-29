import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'
import type { PracticeAttemptRow } from '@/features/practice/practice-history-types'

export type { PracticeAttemptRow }

export type PracticeWeakQuestion = {
  question_no: number
  part: number
  times_answered: number
  times_wrong: number
}

const NOT_YOURS = 'Học viên này không thuộc lớp của bạn.'

export function translateOwnershipError(
  error: { message: string },
  notYoursMessage: string = NOT_YOURS,
): string {
  if (error.message.includes('not yours')) return notYoursMessage
  if (error.message.includes('not authenticated')) {
    return 'Phiên đăng nhập đã hết hạn, tải lại trang.'
  }
  return error.message
}

export function usePracticeWeakQuestions(
  studentId: string | null,
  examId: string | null,
  hasSubmittedAttempt: boolean,
) {
  return useQuery({
    queryKey: ['teacher', 'practice-weak-questions', studentId ?? '', examId ?? ''],
    // Always scope to one exam: question_no repeats across exams, so cross-exam stats merge different questions.
    enabled: studentId !== null && examId !== null && hasSubmittedAttempt,
    queryFn: async (): Promise<PracticeWeakQuestion[]> => {
      const { data, error } = await supabase.rpc('practice_weak_questions', {
        p_student_id: studentId,
        p_exam_id: examId,
      })
      if (error) throw new Error(translateOwnershipError(error))
      return (data ?? []) as PracticeWeakQuestion[]
    },
  })
}
