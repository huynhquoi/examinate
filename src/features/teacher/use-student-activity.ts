import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'
import { translateOwnershipError } from './use-practice-stats'
import type { PracticeAttemptRow } from '@/features/practice/practice-history-types'

const PAGE_SIZE = 20

export type PracticedExam = {
  examId: string
  examTitle: string
}

type PracticeHistoryRpcRow = PracticeAttemptRow & { total_count: number }

export function usePracticeHistoryPage(
  studentId: string | null,
  examId: string | null,
  page: number,
) {
  return useQuery({
    queryKey: ['teacher', 'practice-history-page', studentId ?? '', examId ?? '', page],
    enabled: studentId !== null,
    queryFn: async (): Promise<{ attempts: PracticeAttemptRow[]; total: number }> => {
      const { data, error } = await supabase.rpc('practice_history_page', {
        p_student_id: studentId,
        p_exam_id: examId,
        p_limit: PAGE_SIZE,
        p_offset: (page - 1) * PAGE_SIZE,
      })
      if (error) throw new Error(translateOwnershipError(error))
      const rows = (data ?? []) as PracticeHistoryRpcRow[]
      return {
        attempts: rows,
        total: rows[0]?.total_count ?? 0,
      }
    },
  })
}

export function usePracticeStudentExams(studentId: string | null) {
  return useQuery({
    queryKey: ['teacher', 'practice-student-exams', studentId ?? ''],
    enabled: studentId !== null,
    queryFn: async (): Promise<PracticedExam[]> => {
      const { data, error } = await supabase.rpc('practice_student_exams', {
        p_student_id: studentId,
      })
      if (error) throw new Error(translateOwnershipError(error))
      return ((data ?? []) as { exam_id: string; exam_title: string }[]).map((r) => ({
        examId: r.exam_id,
        examTitle: r.exam_title,
      }))
    },
  })
}

export type TeacherDictationRow = {
  attempt_id: string
  exam_id: string
  exam_title: string
  part: number
  order_index: number
  correct_count: number
  blanks_total: number
  duration_seconds: number
  submitted_at: string
}

type DictationHistoryRpcRow = TeacherDictationRow & { total_count: number }

export function useDictationHistoryPage(studentId: string | null, page: number) {
  return useQuery({
    queryKey: ['teacher', 'dictation-history-page', studentId ?? '', page],
    enabled: studentId !== null,
    queryFn: async (): Promise<{ attempts: TeacherDictationRow[]; total: number }> => {
      const { data, error } = await supabase.rpc('dictation_history_page', {
        p_student_id: studentId,
        p_limit: PAGE_SIZE,
        p_offset: (page - 1) * PAGE_SIZE,
      })
      if (error) throw new Error(translateOwnershipError(error))
      const rows = (data ?? []) as DictationHistoryRpcRow[]
      return {
        attempts: rows,
        total: rows[0]?.total_count ?? 0,
      }
    },
  })
}
