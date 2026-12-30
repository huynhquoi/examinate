import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'
import type { AttemptMode } from './stats-schema'

const DAY_MS = 86_400_000
const VN_OFFSET_MS = 7 * 3_600_000

export type StatsScope = { classId: string | null; days: number | null; mode?: AttemptMode | null }

export type StatsExam = {
  examId: string
  title: string
  attempts: number
  students: number
  fullTests: number
  avgTotal: number | null
}

export type StatsPart = { part: number; answered: number; correct: number }

export type StatsOverview = { attempts: number; students: number; exams: StatsExam[]; parts: StatsPart[] }

export type WrongRow = {
  exam_id: string
  exam_title: string
  question_no: number
  part: number
  answered: number
  wrong: number
  students_answered: number
  students_wrong: number
  skipped: number
}

export type QuestionChoices = {
  part: number
  answered: number
  correct: number
  skipped: number
  chose_a: number
  chose_b: number
  chose_c: number
  chose_d: number | null
}

// Start of the Vietnamese day, today included: the same window as admin_learning_activity.
const sinceDaysAgo = (days: number) => {
  const today = Math.floor((Date.now() + VN_OFFSET_MS) / DAY_MS)
  return new Date((today - days + 1) * DAY_MS - VN_OFFSET_MS).toISOString()
}

export const sinceArg = (days: number | null) => (days === null ? null : sinceDaysAgo(days))

const scopeArgs = ({ classId, days, mode }: StatsScope) => ({
  p_class_id: classId,
  p_since: sinceArg(days),
  // Left out when unset, so pages without the selector still work on a database that lacks the parameter.
  ...(mode ? { p_mode: mode } : {}),
})

export async function callStats<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args)
  if (error) throw new Error(error.code === '42501' ? 'Lớp không tồn tại hoặc không phải lớp của bạn.' : error.message)
  return data as T
}

export function useStatsOverview(scope: StatsScope) {
  return useQuery({
    queryKey: ['teacher', 'practice-stats', 'overview', scope],
    placeholderData: keepPreviousData,
    queryFn: () => callStats<StatsOverview>('practice_stats_overview', scopeArgs(scope)),
  })
}

export function useWrongRate(scope: StatsScope, part: number | null, minAnswered: number) {
  return useQuery({
    queryKey: ['teacher', 'practice-stats', 'wrong-rate', scope, part, minAnswered],
    placeholderData: keepPreviousData,
    queryFn: () =>
      callStats<WrongRow[]>('practice_wrong_rate', {
        ...scopeArgs(scope),
        p_part: part,
        p_min_answered: minAnswered,
      }),
  })
}

export function useQuestionChoices(scope: StatsScope, examId: string, questionNo: number) {
  return useQuery({
    queryKey: ['teacher', 'practice-stats', 'choices', scope, examId, questionNo],
    queryFn: async () => {
      const rows = await callStats<QuestionChoices[]>('practice_question_choices', {
        ...scopeArgs(scope),
        p_exam_id: examId,
        p_question_no: questionNo,
      })
      return rows[0] ?? null
    },
  })
}
