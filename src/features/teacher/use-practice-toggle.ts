/**
 * Công tắc `exams.practice_enabled` — qua PostgREST + RLS, KHÔNG Edge Function.
 *
 * RLS "GV toan quyen tren de cua minh" đã cho `authenticated` update `exams` của
 * mình (cùng lý do đầu `use-exam-links.ts`); thêm một Edge Function ở đây chỉ là một
 * lớp không làm gì. `practice_enabled` ĐỘC LẬP với `is_published` — RPC
 * `practice_start_attempt` (phase 01) chỉ kiểm cột này, không kiểm `is_published`.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase-client'

export function useSetPracticeEnabled() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { examId: string; practiceEnabled: boolean }): Promise<void> => {
      const { error } = await supabase
        .from('exams')
        .update({ practice_enabled: input.practiceEnabled })
        .eq('id', input.examId)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['teacher', 'exams'] }),
  })
}
