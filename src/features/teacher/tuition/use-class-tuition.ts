import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'
import { ROSTER_KEY } from '../use-students'

// Under the roster key: moving, removing or deleting a student refreshes tuition too.
export const TUITION_KEY = [...ROSTER_KEY, 'tuition'] as const

export type TuitionTotals = {
  due: number
  collected: number
  outstanding: number
  overpaid: number
  left_net: number
  member_count: number
  debtor_count: number
  unset_count: number
}

export type TuitionStudent = {
  student_id: string
  full_name: string
  is_member: boolean
  has_override: boolean
  override_reason: string | null
  due: number | null
  net: number
  outstanding: number
  overpaid: number
  left_net: number
}

export type ClassTuition = { tuition_fee: number | null; totals: TuitionTotals; students: TuitionStudent[] }

export type EntryKind = 'payment' | 'refund'
export type PayMethod = 'cash' | 'transfer'

export type TuitionEntry = {
  id: string
  student_id: string
  student_name: string
  kind: EntryKind
  amount: number
  paid_on: string
  method: PayMethod
  note: string | null
  recorded_at: string
  recorded_by_name: string | null
  voided_at: string | null
  voided_by_name: string | null
  void_reason: string | null
}

export function useClassTuition(classId: string) {
  return useQuery({
    queryKey: [...TUITION_KEY, 'class', classId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('class_tuition', { p_class_id: classId })
      if (error) throw new Error(error.message)
      return data as ClassTuition
    },
  })
}

export function useTuitionEntries(classId: string, studentId: string) {
  return useQuery({
    queryKey: [...TUITION_KEY, 'entries', classId, studentId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('class_tuition_entries', { p_class_id: classId, p_student_id: studentId })
      if (error) throw new Error(error.message)
      return data as TuitionEntry[]
    },
  })
}
