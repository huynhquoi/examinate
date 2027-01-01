import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'
import { vnToday } from '../reports/report-format'
import { monthsRange } from './tuition-months'
import { TUITION_KEY, type TuitionTotals } from './use-class-tuition'

export type TuitionClass = TuitionTotals & {
  class_id: string
  class_name: string
  teacher_id: string
  ended_at: string | null
  tuition_fee: number | null
}

export type TuitionDebtor = {
  student_id: string
  full_name: string
  class_id: string
  class_name: string
  due: number
  net: number
  outstanding: number
}

export type TuitionOverview = { totals: TuitionTotals; classes: TuitionClass[]; debtors: TuitionDebtor[] }

export type TuitionMonth = { month: string; paid: number; refunded: number; net: number }

export function useTuitionOverview(teacherId: string | null) {
  return useQuery({
    queryKey: [...TUITION_KEY, 'overview', teacherId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('tuition_overview', { p_teacher_id: teacherId })
      if (error) throw new Error(error.message)
      return data as TuitionOverview
    },
  })
}

export function useTuitionMonthly(teacherId: string | null) {
  const { from, to } = monthsRange(vnToday())
  return useQuery({
    queryKey: [...TUITION_KEY, 'monthly', teacherId, from],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('tuition_monthly', { p_from: from, p_to: to, p_teacher_id: teacherId })
      if (error) throw new Error(error.message)
      return data as TuitionMonth[]
    },
  })
}

// Nobody in the class has an amount to pay: a 0 đ there would read as free.
export const isFeeUnset = (c: TuitionClass) => c.tuition_fee === null && c.unset_count === c.member_count
