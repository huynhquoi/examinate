import { useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'
import { ROSTER_KEY } from '../use-students'
import type { EntryScore } from './entry-score'

const ERRORS: Record<string, string> = {
  '42501': 'Học viên không tồn tại hoặc không thuộc lớp của bạn.',
  '22023': 'Điểm đầu vào không hợp lệ.',
}

export function useSetEntryScore() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ studentId, score }: { studentId: string; score: EntryScore }) => {
      const { error } = await supabase.rpc('student_entry_score_set', {
        p_student_id: studentId,
        p_total: score.total,
        p_listening: score.listening,
        p_reading: score.reading,
      })
      if (error) throw new Error(ERRORS[error.code] ?? error.message)
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: ROSTER_KEY }),
  })
}
