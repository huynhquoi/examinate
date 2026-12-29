import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'
import { ROSTER_KEY } from '../use-students'

export type RecentItem = {
  id: string
  kind: 'full' | 'part' | 'dictation'
  parts: number[] | null
  studentId: string
  studentName: string
  examTitle: string
  correct: number
  total: number
  score: number | null
  submittedAt: string
}

export type ActivityDay = { day: string; exam: number; study: number; dictation: number; vocab: number }

export type LearningActivity = { days: ActivityDay[]; recent: RecentItem[] }

export function useLearningActivity(classId: string | null, days: 7 | 30) {
  return useQuery({
    queryKey: [...ROSTER_KEY, 'activity', classId, days],
    // Students submit work without touching the roster key.
    staleTime: 0,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_learning_activity', { p_class_id: classId, p_days: days })
      if (error) throw new Error(error.message)
      return data as LearningActivity
    },
  })
}
