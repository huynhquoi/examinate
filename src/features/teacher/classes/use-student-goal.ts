import { useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'
import { ROSTER_KEY } from '../use-students'

const ERRORS: Record<string, string> = {
  '42501': 'Học viên không tồn tại hoặc không thuộc lớp của bạn.',
  '22023': 'Mục tiêu phải từ 10 đến 990 và chia hết cho 5.',
}

export function useSetStudentGoal() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ studentId, target }: { studentId: string; target: number | null }) => {
      const { error } = await supabase.rpc('student_goal_set', { p_student_id: studentId, p_target: target })
      if (error) throw new Error(ERRORS[error.code] ?? error.message)
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: ROSTER_KEY }),
  })
}
