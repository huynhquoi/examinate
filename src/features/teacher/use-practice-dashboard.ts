import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'
import { translateOwnershipError, type PracticeWeakQuestion } from './use-practice-stats'

const EXAM_NOT_YOURS = 'Đề này không phải của bạn.'

export type PracticeExamSummary = {
  total_attempts: number
  submitted_attempts: number
  distinct_students: number
  full_attempts: number
  avg_total_score: number | null
  avg_raw_percent: number | null
}

export type PracticeOverviewRow = {
  exam_id: string
  exam_title: string
  is_disabled: boolean
  total_attempts: number
  submitted_attempts: number
  distinct_students: number
  avg_total_score: number | null
}

export type PracticeTopWrongRow = {
  exam_id: string
  exam_title: string
  question_no: number
  part: number
  times_answered: number
  times_wrong: number
}

export function usePracticeExamSummary(examId: string | null) {
  return useQuery({
    queryKey: ['teacher', 'practice-exam-summary', examId ?? ''],
    enabled: examId !== null,
    queryFn: async (): Promise<PracticeExamSummary> => {
      const { data, error } = await supabase.rpc('practice_exam_summary', { p_exam_id: examId })
      if (error) throw new Error(translateOwnershipError(error, EXAM_NOT_YOURS))
      const row = (data ?? [])[0] as PracticeExamSummary | undefined
      if (!row) throw new Error('Không nhận được thống kê từ server.')
      return row
    },
  })
}

export function usePracticeExamWeakQuestions(examId: string | null) {
  return useQuery({
    queryKey: ['teacher', 'practice-exam-weak-questions', examId ?? ''],
    enabled: examId !== null,
    queryFn: async (): Promise<PracticeWeakQuestion[]> => {
      const { data, error } = await supabase.rpc('practice_exam_weak_questions', {
        p_exam_id: examId,
      })
      if (error) throw new Error(translateOwnershipError(error, EXAM_NOT_YOURS))
      return (data ?? []) as PracticeWeakQuestion[]
    },
  })
}

export function usePracticeDashboardOverview() {
  return useQuery({
    queryKey: ['teacher', 'practice-dashboard-overview'],
    queryFn: async (): Promise<PracticeOverviewRow[]> => {
      const { data, error } = await supabase.rpc('practice_dashboard_overview')
      if (error) throw new Error(translateOwnershipError(error))
      return (data ?? []) as PracticeOverviewRow[]
    },
  })
}

export function usePracticeTopWrongQuestions(limit = 10) {
  return useQuery({
    queryKey: ['teacher', 'practice-top-wrong-questions', String(limit)],
    queryFn: async (): Promise<PracticeTopWrongRow[]> => {
      const { data, error } = await supabase.rpc('practice_top_wrong_questions', {
        p_limit: limit,
      })
      if (error) throw new Error(translateOwnershipError(error))
      return (data ?? []) as PracticeTopWrongRow[]
    },
  })
}
