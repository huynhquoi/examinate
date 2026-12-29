import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'
import { ROSTER_KEY } from '../use-students'

export type AdminOverview = {
  counts: { exams: number; hiddenExams: number; students: number; classes: number; classesWithStudents?: number }
  todo: { studentsNoClass: number; studentsNoAccount: number; orphanAccounts: number; examsToReview?: number }
}

// Under the roster key: every change to a person or a class also refreshes these numbers.
export function useAdminOverview() {
  return useQuery({
    queryKey: [...ROSTER_KEY, 'overview'],
    // Exams and submissions change without touching the roster key.
    staleTime: 0,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_overview')
      if (error) throw new Error(error.message)
      return data as AdminOverview
    },
  })
}
